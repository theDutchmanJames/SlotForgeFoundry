// Help: the Buildings page.
import type { HelpArticle } from './start.ts';
export default [
  {
    id: 'buildings',
    title: 'Buildings',
    note: 'Pick a standard building, change what you like, and print it as a kit of flat parts.',
    words: 'garage pit building tower grandstand gantry marshal kit browse preset theme scene',
    tools: ['buildings'],
    related: ['building-space', 'building-draw', 'building-storeys', 'building-kit', 'planner-buildings'],
    body: `<ol class="help-howto">
      <li>Choose <b>Browse buildings</b> at the bottom left. Click a picture to see it larger, then <b>Open this building</b>.</li>
      <li><b>Theme</b> there shows what goes together in one scene, such as <b>Harbour</b> or <b>Old airfield</b>. It works along with the groups and the search.</li>
      <li>Set the <b>Scale</b> under the picture. The whole building grows or shrinks with it.</li>
      <li>Click a wall, the roof or a door in the picture, or a part in the list. Its settings open at the right.</li>
      <li>Or go by the buttons over the picture, from <b>Size and storeys</b> to <b>Printing</b>. Only those that suit the building are there.</li>
      <li><b>Save to Library</b> keeps it, so you can put it in a layout. <b>Export kit</b> gives the parts to print.</li>
    </ol>
    <p>What you change shows at once; <b>Undo</b> takes it back.</p>
    <p class="help-tip"><b>Tip:</b> <b>Apart</b> shows how the parts go together, and <b>Look inside</b> cuts the top away. The eye beside a part hides it.</p>`,
  },
  {
    id: 'building-space',
    title: 'A building for the space you have',
    note: 'Find the buildings that fit a piece of table, or open one in your own size.',
    words: 'space size fit length width table small low filter search my size browse resize',
    related: ['buildings', 'planner-buildings'],
    body: `<ol class="help-howto">
      <li>In <b>Browse buildings</b>, fill in <b>My space</b>: how long and how wide the piece of table is. It counts either way round, and one of the two is enough.</li>
      <li>What is left fits. <b>Can be made to fit</b> means it fits once it is made smaller.</li>
      <li>Click one, and under <b>Size to open it in</b> choose <b>My size</b> to set its width and depth.</li>
    </ol>
    <p>The walls get longer or shorter. Doors and windows keep their size and move along; what no longer fits is left out, and Foundry says what.</p>
    <p>Grandstands, bridges and other kits with a set shape open as designed. Change those with their own settings, or with the <b>Scale</b>.</p>`,
  },
  {
    id: 'building-house-colours',
    title: 'House colours and sets in one style',
    note: 'Three colours for your whole circuit, and buildings that go together, saved in one go.',
    words: 'house colours paint set style match same colour together circuit strong light dark scheme',
    related: ['buildings', 'planner-buildings', 'building-trim'],
    body: `<ol class="help-howto">
      <li>Under <b>Colours</b>, find <b>House colours</b>. Choose a <b>Strong colour</b>, a <b>Light colour</b> and a <b>Dark colour</b>.</li>
      <li>Under <b>What takes which</b>, choose the colour of the walls, the roof, the doors and the rest. Walls and roofs can stay <b>By texture</b>.</li>
      <li>Click <b>Paint this building in them</b>. It follows when you change them, until you give a part a colour of its own.</li>
    </ol>
    <p><b>Use them for every standard building I open</b> starts each new one in your colours. Buildings you saved before keep theirs.</p>
    <p>For buildings that already go together, choose <b>Browse buildings</b> and then <b>Sets in one style</b>. Each set has six or seven buildings, in <b>The set's own</b> colours or in <b>My house colours</b>. <b>Save all</b> puts them under <b>My buildings</b>, to place in the Track Planner.</p>`,
  },
  {
    id: 'building-draw',
    title: 'Windows, doors and drawing',
    note: 'Add windows and doors to a wall by number, or drag them in a drawing of the wall.',
    words: 'window door opening shutter louvred box flowers awning rounded sill lintel arch draw wall footprint',
    related: ['buildings', 'building-storeys'],
    body: `<ul class="help-list">
      <li><b>Doors and windows</b>: choose a wall at the top right, then add a window or a door. Click one in the small drawing to set its size and place.</li>
      <li><b>Draw</b> shows the wall flat. Drag an opening to move it, or its corners to size it.</li>
      <li>In the drawing, a chosen window or door can get another shape, and extras such as a sill or shutters.</li>
      <li>A window can have <b>Shutters</b>, open or closed, and a <b>Window box</b> with plants, each in a colour of its own.</li>
      <li>On a box building, <b>Dress the windows</b> gives every window shutters, a window box or an awning at once: on the whole building, a storey or a wall. An <b>Awning over it</b> can be sloping or rounded.</li>
      <li>On an L-, U- or T-shaped building, <b>Draw</b> also changes the outline of the floor.</li>
    </ul>`,
  },
  {
    id: 'building-storeys',
    title: 'Storeys, roofs and rooms',
    note: 'Stack up to four storeys, choose the roof, and divide the ground floor into rooms.',
    words: 'steel beam truss girder frame storey floor roof pitch hip gable flat chimney rooms partition stairs stand texture brick detail simple cornice quoin sash awning felt shop front porch annex loading dock canopy paddock hospitality tent tyre gallery endurance scoreboard position campsite scaffold pipes duct valve conveyor belt hopper sign unit dome archway tunnel hillside hill sloped plinth lantern crown scaffold scaffolding builders construction site unfinished half built re-roof props shoring factory smokestack turret belfry bell clock spire battlements castle skylight glass glazing silo tank water tower cooling gasholder industry buttress',
    related: ['buildings', 'building-draw', 'building-textures', 'building-kit'],
    body: `<ul class="help-list">
      <li><b>Add a storey</b>, at the top right: each has its own size and place, and can be open above a low wall.</li>
      <li><b>Roof</b>: flat, sloped, hip, arched and more.</li>
      <li><b>Rooms</b>, under <b>Size and storeys</b>, splits the ground floor, for a row of garages.</li>
      <li><b>How much detail</b>, under <b>Printing</b>, on a box, shaped or connected building: <b>Detailed</b> sets the windows back and finishes the corners, storeys and roof. On a pit building it adds finer glazing, lines, roofing felt, doors with windows, and doors, windows and cooling units to glue on. On a box building, a shop window or a door can have a striped <b>Awning over it</b>, under <b>Doors and windows</b>. <b>Simple</b> takes that off for a quicker print.</li>
      <li><b>Add-ons</b>, on a box building, has a front that rises over the roof, a porch, a side building, a set-back entrance, a balcony, a bay window, steel stairs or a caged ladder up the outside, a <b>Loading dock</b> with a canopy, <b>Pipes and ducts</b>, a row of <b>Buttresses</b>, a <b>Factory chimney</b> beside it, <b>Scaffolding</b> and <b>Timber props</b>, a <b>Corner tower</b>, a <b>Clock tower</b>, a <b>Roof lantern</b>, a <b>Glass roof</b>, units or a giant shape on a flat roof, lettering on a sloped one and an upright sign.</li>
      <li>A <b>Passage</b> goes right through a building, from the front to the back or from the left to the right, with a round, pointed or flat top, stones round both ends and walls and a ceiling inside. Choose Yes for <b>Track runs through</b> and the base is open there: the road lies on the table. Make it wider than your track. On the Track Planner a building with such a passage sets itself over the road when you drop it there.</li>
      <li>To reach the inside, open <b>Roof</b>, <b>Glued or loose</b>, and set <b>The roof</b> or <b>The floors between storeys</b> to <b>Lifts off</b>. They drop back in place by the rim under them, with no glue. Change <b>Play round the rim, each side</b> if yours are too tight or too loose.</li>
      <li><b>Places for cars</b> marks a numbered bay for each car, with shelves for more levels, behind an open or a glazed front. Set the room for a car to your own cars.</li>
      <li><b>Place for a device</b> keeps room free for a power supply or a lap counter, with a low rim that holds it. Add a <b>Cable exit</b> for its cables and <b>Air slots</b>, in a wall or the roof, for what gets warm. The sizes of the device and the cable are real ones, the same at every scale.</li>
      <li>A building over the track can lift off to reach a car. In its passage, <b>Drops back into place on</b> gives it plates or feet that stay on the table, with the <b>Play round them</b> you set, and <b>To lift it by</b> gives it notches for your fingers. Tape the plates to the table; do not glue the building to them.</li>
      <li><b>Sloping ground</b> sets a building level on a plinth whose foot follows the slope. Choose the <b>Low side</b> and how far <b>The ground falls</b>; every door has steps down to the ground. Put it on a ground on the Track Planner: that rises under the building to match, by itself.</li>
      <li>A <b>Corner tower</b> stands on the ground or begins up the wall as a turret. A <b>Clock tower</b> goes on the roof or against a wall, with one to four <b>Clock faces</b> and an open <b>Belfry</b> if you like. Both have a pointed, domed, bell-shaped or flat roof. Glue clear sheet behind the panes of a <b>Roof lantern</b> or a <b>Glass roof</b>.</li>
      <li><b>Scaffolding</b> stands on the table in front of a wall, or <b>Round a corner</b>. Set how many <b>Decks</b>, the <b>Height from deck to deck</b> and how far <b>Away from the wall</b>; add ladders, netting or sheets, and striped boards along the foot. Its frames print flat and glue together at the posts.</li>
      <li>For a building that is going up, switch on <b>Still being built</b>, under <b>Walls</b>, <b>Under construction</b>. The top walls stop short in steps of whole bricks, windows and doors are empty holes, and the roof is <b>Bare timbers</b> or not there yet. Switch it off and the finished building is back.</li>
      <li><b>Browse buildings</b>, <b>Old airfield</b>, has a control tower, huts, a large hangar with sliding doors and runway concrete with your own number.</li>
      <li><b>Browse buildings</b>, <b>Steel and works</b>, has steel halls, a pipe bridge over the track, overhead cranes and works with a fire escape.</li>
      <li><b>Browse buildings</b>, <b>Industry</b>, has an abandoned factory, its ruin, steelworks, an old brewery, a power station, warehouses with loading docks, a works with pipes and ducts, and conveyors that carry coal or gravel over the track; and factory chimneys, silos, storage tanks, water towers, a cooling tower, gasholders, and a mill and a boiler house with a chimney of their own.</li>
      <li>For the paddock, <b>Add-ons</b> has a <b>Glass gallery</b> that stands out from an upper storey, a <b>Fabric awning</b> on posts or brackets with a <b>Name along the edge</b>, a <b>Tyre rack</b> and a <b>Position board</b>. Type a place and a number in each row of the board, such as 1 27.</li>
      <li><b>Browse buildings</b>, <b>Paddock and endurance</b>, has a hospitality building, tyre tents, pits with a gallery, a scoreboard tower, a scaffold stand and a campsite.</li>
      <li>In <b>Printing</b>, <b>Make it low relief</b> turns a building into a shallow front with an open back, to stand against a wall.</li>
      <li>For the back of the table: in <b>Walls</b>, <b>Against a backdrop</b>, choose the <b>Side cut off</b>, <b>How deep it stays</b> and what <b>The cut side is</b>: open, closed and flat, or closed with two holes that hang on screws. <b>Browse buildings</b> has a pit building and a row of warehouses made this way.</li>
      <li><b>Pit buildings</b> also has open pits from the early days and a pit wall in sections: tick the timing platform, flag cage, half gantry and podium you want.</li>
      <li>On a shaped building, a dome can have ribs and a lantern, and a flat roof a stepped crown and a sign.</li>
      <li><b>Walls</b> has bricks, planks, stone and more, for <b>All walls</b> or for one wall. <b>Roof</b> has tiles, shingles and seams, and <b>Floors</b> a floor for each storey and room.</li>
      <li><b>Steelwork</b>, under <b>Size and storeys</b> on a box building, puts <b>Steel frames inside</b> and steel columns against the walls. Leave the roof off and walls out to show the frames; with frames, all four walls can go.</li>
      <li><b>Stand and stairs</b> raises the building off the table.</li>
    </ul>
    <p>Which of these you see depends on the kind of building.</p>`,
  },
  {
    id: 'building-textures',
    title: 'Walls, floors and wear',
    note: 'Bricks, boards, tiles and paving as pictures, another floor for each storey or room, and a building that has seen better days.',
    words: 'band row course dog-tooth soldier dentil advert sign painted faded ghost ivy creeper wisteria rose climbing plant leaves patch half part second two materials bay render mended hole breach rubble texture pattern material brick stone concrete render metal wood tiles floor room storey balcony workshop indoors outdoors cobbles parquet decking gravel grating roof slates thatch wear worn old ruin chips cracks missing damage weathered derelict abandoned empty boarded bricked broken window rafters collapsed joint size uneven rounded',
    related: ['building-storeys', 'buildings', 'building-kit'],
    body: `<ol class="help-howto">
      <li>In <b>Walls</b>, choose a <b>Material</b>: for <b>All walls</b>, or for the wall chosen at the top. <b>Foot of the walls</b> puts another one along the bottom.</li>
      <li>For two materials on one wall, click <b>Patch of another material</b> under <b>Patches</b>. Pick its <b>Material</b> and a place such as <b>Right half</b> or <b>Upper half</b>, or type where it starts and ends. <b>Smooth strip round it</b> frames it in the colour of the trim.</li>
      <li>On a brick wall of a box building, <b>Brick band</b> under <b>Brick bands</b> puts rows of brick in another colour, standing out, upright or as a dog-tooth row; once, or again every so many rows.</li>
      <li><b>Painted advert</b>, under <b>Painted adverts</b>, paints a large old sign on a wall without windows. Type up to three lines, choose its colours and border, and set <b>Worn away</b> for how much has flaked off.</li>
      <li><b>Climbing plant</b>, under <b>Climbing plants</b>, grows ivy, a creeper, wisteria or a rose up a wall, from the ground or a corner. <b>Covered in leaves</b> sets how thick it is, <b>Another shape</b> gives another plant. It keeps clear of windows and doors.</li>
      <li>In <b>Size and storeys</b>, under <b>Floors</b>, click <b>Whole building</b> and pick a floor. Click it again to fold the pictures away.</li>
      <li>For another floor on one storey, choose the storey at the top first. Its balcony can have one of its own too.</li>
      <li>With partitions or dividing walls there is a small plan with numbered rooms. Click a room to choose its floor.</li>
      <li>Under <b>Broken walls</b>, click <b>Broken piece</b> for a hole, fallen plaster or a broken top, with rubble at its foot if you like. On a shaped or a connected building, choose the storey or the section at the top first; there it makes holes and fallen plaster.</li>
      <li>Under <b>Joints and wear</b>, slide <b>Wear</b> up for chips, cracks and missing pieces. 0 % is as new.</li>
    </ol>
    <ul class="help-list">
      <li><b>Same as the rest</b> follows the building again.</li>
      <li><b>Joint width</b> and <b>Joint depth</b> set the lines between the bricks. A pattern too fine for the scale is drawn larger, so it still prints.</li>
      <li><b>Uneven faces</b> sets bricks, blocks and stones back by differing amounts. <b>Rounded edges</b> softens the rim of the base and of a flat roof.</li>
      <li>A wall needs to be 1.2 mm thick for wear. A smooth floor or roof does not wear.</li>
      <li>Other buildings whose walls you can choose have <b>Wear</b> on their own card: free-standing walls, pit buildings, open pits, car shelters, the hangar, the airfield tower, huts and runway, the round tower, the track bridge, the arch house, the tunnel portal, the hunting tower and the level crossing.</li>
      <li>For an empty building, <b>State of every window</b>, under <b>Doors and windows</b>, has <b>Boarded up</b>, <b>Bricked up</b> and <b>Broken panes</b>. <b>As new</b> clears them all. Click one window or door to set its own <b>State</b>.</li>
      <li><b>Damage</b>, under <b>Roof</b>, takes tiles away, bares the rafters or brings a corner down. <b>Another pattern</b> puts it in other places, <b>Mend the roof</b> clears it.</li>
      <li>Take a partition out and the new room gets the floor of the larger part.</li>
    </ul>`,
  },
  {
    id: 'building-vary',
    title: 'Age and variations',
    note: 'Make a building older in one click, let the app draw variations of it, or build a street of them.',
    words: 'age old new used worn ruined damage surprise random variation different street row weathered abandoned',
    body: `
    <p>Open a building and choose the section <b>Age and variations</b>. A card that has no use for the building is left out.</p>
    <ul class="help-list">
      <li><b>Age</b>: <b>Used</b> wears the walls and fades the paint a little. <b>Worn</b> also takes tiles off, lets plaster fall, breaks or boards up a few windows and lets plants climb. <b>Ruined</b> opens the roof and breaks holes in the walls. <b>New</b> cleans the building.</li>
      <li>Press the same age again for other damage. All of it stays in the ordinary settings, such as <b>Wear</b> under <b>Walls</b> and <b>Damage</b> under <b>Roof</b>, so you can change or remove any of it.</li>
      <li><b>New</b> also takes away wear and damage you set by hand. <b>Undo</b> brings it back.</li>
      <li><b>Surprise me</b> draws a variation of the building, as often as you press it. Under <b>What may change</b>, choose from <b>Colours</b>, <b>Walls</b>, <b>Roof</b>, <b>Doors and windows</b>, <b>Add-ons</b> and <b>Sizes</b>. The kind of building, its scale, the way through it, the wall thickness and your texts stay as they are.</li>
      <li>Each variation starts from the building you had. Change something yourself, and the next ones start from that. <b>Undo</b> goes back one at a time.</li>
      <li><b>A street of it</b> puts variations of the building side by side: set <b>How many houses</b>, <b>How much they differ</b> and their <b>Age</b>, then press <b>Make a street</b>. <b>Mixed</b> gives every house an age of its own. The street is a new building; the one you saved stays as it was.</li>
      <li>In <b>Browse buildings</b>, <b>Make a street of it</b> does the same with a standard building or one of your own.</li>
      <li>A building that cannot stand between neighbours has no street: one with add-ons on its side walls, for example, or a stand on legs.</li>
    </ul>`,
  },
  {
    id: 'building-row',
    title: 'A row of houses',
    note: 'A street of different houses in one go, each of them a building you can change and print by itself.',
    words: 'terrace street houses neighbours backdrop canal village seaside old town slope corner shop archway pavement low relief',
    body: `
    <p>Choose <b>Browse buildings</b> and then <b>Make a row of houses</b>. The houses stand wall against wall, and nothing of one reaches into the next.</p>
    <ol class="help-howto">
      <li>Choose a <b>Style</b>: a canal street, a brick terrace, a village street, the seaside or an old town. Its houses share walls, windows, roofs and colours that go together.</li>
      <li>Set <b>How many houses</b>, 2 to 12, and their size: by <b>The width of the houses</b> or by <b>The length of the row</b>.</li>
      <li>Set <b>How much they differ</b>, from all alike to all different.</li>
      <li>Press <b>Another row</b> until you like it. The <b>Row number</b> gives the same row again.</li>
    </ol>
    <ul class="help-list">
      <li><b>Fewest storeys</b> and <b>Most storeys</b> say how high the houses are; <b>Kind of roof</b> and <b>Ridge</b> what is on top of them.</li>
      <li><b>Print</b> makes whole houses, or fronts only for a backdrop against a wall.</li>
      <li>A corner house has windows round the corner, and now and then a round tower. <b>Shops</b> puts a shop in none, some or all of the houses. <b>An archway through one house</b> needs a house that is wide enough for it.</li>
      <li><b>Age</b> makes all the houses used, worn or ruined, or each of them different.</li>
      <li><b>Ground</b> lets the street go down to the left or the right: each house stands lower than the one before it, by what you set. The row itself still stands on a flat table.</li>
      <li>Click a house in the drawing of the street. <b>Another house here</b> changes that one alone. <b>Open this house</b> opens it with all the settings of a building; <b>Back to the row</b> puts it back as you made it.</li>
    </ul>
    <p>A house you changed yourself stays as it is when you change a setting of the row. The others are made again. The row is one building in your Library, and stands on a track plan as one. <b>Save on its own</b> keeps a copy of the open house apart from the row.</p>
    <p class="help-tip"><b>Tip:</b> Press <b>Export kit</b> with a house open for the kit of that house. With the row open you get them all, a folder for each house.</p>`,
    related: ['buildings', 'building-kit', 'building-storeys'],
  },
  {
    id: 'building-desert-night',
    title: 'Desert race and night race in the city',
    note: 'Clay houses, a motel, a tall roadside sign, glass towers, a hotel over the track and large curved roofs.',
    words: 'desert clay adobe mud house dome beams motel rooms walkway porch diner sign pole arrow star bulbs water tower fuel stop pumps night city glass tower skyscraper fins crown hotel bridge span curved roof cantilever stand facade',
    related: ['buildings', 'building-racing', 'planner-buildings', 'building-kit'],
    body: `<ul class="help-list">
      <li><b>Clay house</b>: one to three storeys that step back, with soft corners, a level or wavy top edge, beam ends, a ladder, a dome and a yard with an oven.</li>
      <li><b>Tall roadside sign</b>: write your own words on up to three boards, on one or two poles, with bulbs, a star and an arrow.</li>
      <li><b>Covered walkway</b>, under <b>Shop front and extras</b>, puts a roof on posts along any wall of a box building. Let it reach out far and set <b>Fuel pumps under it</b> for a fuel stop.</li>
      <li><b>Row of roof beams</b> lets round or square beam ends, or water spouts, stick out of any wall. For a soft edge round a flat roof choose the railing <b>Clay, a soft wavy edge</b>.</li>
      <li><b>Glass front</b> covers a wall with panes, past several storeys if they stand flush. The panes are printed, or open so that you can glue clear sheet behind them. <b>Fins</b> stand out from it.</li>
      <li><b>Glass tower</b> has five outlines and four tops; <b>Hotel over the track</b> leaves the room you set for the cars under it.</li>
      <li>A grandstand has a <b>Large curved roof</b> on its Roof card. Ribs from behind carry it, so no post stands in front of the seats.</li>
    </ul>
    <p>The sides of the towers and the ribs of the roof print flat. The curved roof prints standing on its end: use a brim.</p>
    <p class="help-tip"><b>Tip:</b> In <b>Browse buildings</b> the themes <b>Desert race</b> and <b>Night race in the city</b> show what goes with these.</p>`,
  },
  {
    id: 'building-racing',
    title: 'Ovals, drag strips and club racing',
    note: 'Ribbed walls, catch fences, scoreboards with loose numbers, a lap pylon and a drag strip start.',
    words: 'oval banking banked speedway drag strip dragster club catch fence mesh rib wall scoreboard score number plates hooks slots digits lap pylon start lights christmas tree water box burnout staging lanes steep stand awning members barn commentary stilts',
    related: ['buildings', 'building-storeys', 'planner-buildings', 'building-kit'],
    body: `<ul class="help-list">
      <li><b>Ribs</b> on a wall stand up its back, its front or both, straight or wider at the foot, with <b>A beam along the top</b>. They follow the wall round a bend.</li>
      <li><b>Catch fence on top</b> of a wall puts mesh between posts, upright or leaning over the track by as many degrees as you set. The posts push into holes in the wall.</li>
      <li>A grandstand has more <b>Steps in an aisle for each row</b> when its rows are steep, an <b>Edge of the roof</b> with a scalloped or pointed awning, and a card <b>Name and catch fence</b>.</li>
      <li><b>Hand-turned scoreboard</b>: write your own <b>Numbers, a comma between rows</b>. Every figure is a loose plate on a hook or in a slot, so you can change the score as you race.</li>
      <li>The same board goes on any wall of a box building: a <b>Number board</b>, under <b>Shop front and extras</b>. A <b>Loading door</b> with a hoist beam, as high in a barn or a mill, is there too.</li>
      <li><b>Lap pylon</b>: the numbers from the first place down, on one, two or four sides, fixed or as plates that slide in.</li>
      <li><b>Drag strip start</b>: flat tiles for 1 to 4 lanes. A length of 0 leaves the waiting lanes or the water box out.</li>
    </ul>
    <p>Print the plates in white and stop the printer for a dark colour where the figures begin, or paint the figures: they stand up from the plate.</p>
    <p class="help-tip"><b>Tip:</b> In <b>Browse buildings</b> the themes <b>Old banked oval</b>, <b>Speedway and drag strip</b> and <b>Club racing</b> show what goes with these.</p>`,
  },
  {
    id: 'building-signs',
    title: 'Signs, notice boards and roof signs',
    note: 'Your own words and your own picture on a building, loudspeakers, floodlights and giant shapes.',
    words: 'sign signs board boards notice times races programme words letters text name logo picture svg emblem badge railing awning canopy fascia banner diamond oval rim loudspeaker speaker horn tannoy floodlight lamp lattice frame roof giant spark plug tyre piston helmet oil can trophy cup grandstand stand',
    related: ['buildings', 'building-storeys', 'building-racing', 'building-kit'],
    body: `<ul class="help-list">
      <li>Under <b>Shop front and extras</b>, the button of an add-on puts it where it fits first. Then type your own words and move it.</li>
      <li><b>Row of signs</b>: one to six signs side by side, each with its own words, as a rectangle, <b>Rounded</b>, <b>Oval</b>, <b>Diamond</b> or <b>Banner</b>. <b>Fixed to</b> says whether they hang on the wall, on a railing or on the edge of a canopy or awning. Long words go on two or three lines by themselves.</li>
      <li><b>Notice board</b>: a <b>Heading</b> and up to ten rows, such as times and races, in up to three colours. The rows are all in letters of one size.</li>
      <li><b>Picture sign</b>: press <b>Choose an SVG file</b>. The filled shapes of your drawing are printed, in up to four paints that you can change under it. The building keeps the picture, so you can move or delete the file.</li>
      <li><b>Row of loudspeakers or lights</b>: on a wall, or on <b>Posts on the table</b>. <b>Loudspeaker or light on a roof</b> puts them on the corners of a flat roof.</li>
      <li><b>Roof sign on a frame</b>: a large board on a lattice frame, with one on <b>The other side</b> as well: the same, <b>Other words</b> or none.</li>
      <li><b>Giant shape</b> has a spark plug, a tyre, a piston, a helmet, an oil can and a trophy as well.</li>
      <li>A grandstand has <b>Signs on the walls</b>, under <b>Add-ons</b>: type what each sign on the front or the back wall says, with a slash (/) between two.</li>
    </ul>
    <p>A sign follows the colour of the doors, its letters that of the windows and trim, until you choose others. Words that would be too small to read are not left out: the app says what to change.</p>
    <p class="help-tip"><b>Tip:</b> A picture must be made of filled shapes in plain colours. In your drawing program, turn words into outlines and lines into shapes first, and trace a photo.</p>`,
  },
  {
    id: 'building-mountain-sea',
    title: 'Mountain pass and seaside',
    note: 'Carved eaves, timber balconies, a viaduct, avalanche galleries, a pier, a lighthouse and beach huts.',
    words: 'mountain alpine pass chalet eaves gable bargeboard balcony hearts flowers chapel bell cable car station viaduct arch arches avalanche gallery snow summit hotel sea seaside beach promenade pier piles lighthouse lamp room lantern boathouse slipway rails huts',
    related: ['buildings', 'building-storeys', 'planner-buildings', 'building-kit'],
    body: `<ul class="help-list">
      <li>Six add-ons go on any box building, under <b>Shop front and extras</b>: <b>Carved eaves</b>, <b>Timber balcony</b>, <b>Bell gable</b>, <b>Cable car platform</b>, <b>Slipway</b> and <b>Lamp room of a lighthouse</b>. A bell gable needs a wall without an overhang of the roof; a lamp room needs a flat roof.</li>
      <li>Every railing has new styles as well: turned balusters, rings, and boards with hearts, diamonds, clover leaves or fir trees cut out.</li>
      <li><b>Stone viaduct</b>: the track runs through the wide arch. Set <b>Arches to the left of it</b> and <b>Arches to the right of it</b>, and what is <b>On top</b>: a road, rails, or flat for a slot track.</li>
      <li><b>Avalanche gallery</b>: a sloping roof over the road, straight or round a bend, with snow or grass on it. Give it the width of your track with its borders.</li>
      <li><b>Pier</b>: it goes over the beach or over the track. Over the track, <b>Middle of the track, from the shore</b> says where the cars pass.</li>
      <li><b>Promenade</b>, <b>Lighthouse</b> and <b>Beach huts</b> each have settings for their size, colours and details.</li>
    </ul>
    <p>The piers, the piles and the pillars keep clear of the track by the widths you set. Check the height too: the tallest car has to fit under <b>Height under the arches</b>.</p>
    <p class="help-tip"><b>Tip:</b> In <b>Browse buildings</b> the themes <b>Mountain pass</b> and <b>Seaside</b> show what goes with these.</p>`,
  },
  {
    id: 'building-trim',
    title: 'Trim, doors, windows in one frame and link bridges',
    note: 'Small layers in one strong colour: strips on the walls, raised panels, roof edges, doors with a window, trusses under a grandstand and a bridge to the next building.',
    words: 'trim strip band accent colour moulding panel clock row group windows frame posts door knob handle bar steps small window roof edge overhang fascia flat roof felt finish raised edge kerb parapet step stepped storey canopy grandstand truss girder lapped boards back wall blocks bench scallops link bridge skywalk upper floor name board walkway legs trestle',
    related: ['buildings', 'building-storeys', 'building-racing', 'building-kit'],
    body: `<ul class="help-list">
      <li><b>Trim strips</b>, on the Walls tab: add a strip and choose <b>Where</b> it goes: under each window, along the windows from corner to corner, along the top, round the floor, at a height you set, or as a raised panel. A panel goes round a row of small windows, or holds a clock.</li>
      <li>A window can be up to five <b>Windows in one frame</b>. Make it wide first; the panes you choose are for each of them.</li>
      <li>For a door, choose <b>Panelled door, a small window in it</b>, and a <b>Handle</b>: a knob or a long one. With a step in front, set how many <b>Steps</b>.</li>
      <li><b>Coloured edge and steps</b>, on the Roof tab: <b>Edge of the roof</b> gives the roof a thin edge in a colour. <b>Roof on the steps</b> puts a roof on every storey of a box building that stands out past the one above it, flat or sloping.</li>
      <li><b>Finish the flat roofs</b>, also on the Roof tab of a box building: roofing felt on the roof and on every step, with the slots of the frames and the tabs of a cut roof hidden under it. <b>Raised edge round them</b> sets how high the edge stands, 0 for none. It leaves room for whatever stands at the edge, and a roof or step with a railing goes without.</li>
      <li>A grandstand has <b>Open trusses</b> under its canopy, <b>Boards on blocks</b> as benches, <b>Lapped boards</b> on its back wall, and a <b>Scalloped trim, in one colour</b> along its roof.</li>
      <li><b>Link bridge</b>, under <b>Shop front and extras</b>: from an upper floor across to the next building. Set its length to the gap between the two, choose the same railing as the buildings, and type the <b>Name on its sides</b>. Its far end rests on the next building or stands <b>On its own legs</b>.</li>
    </ul>
    <p>Strips, panels, frames and handles print with the wall, standing up from it. Choose the colour of the trim once, under Colours, and all of them follow.</p>
    <p class="help-tip"><b>Tip:</b> In <b>Browse buildings</b> the group <b>In one strong colour</b> shows them together.</p>`,
  },
  {
    id: 'building-pegs',
    title: 'Pegs under props',
    note: 'Railings, barriers, lamps, signs and shrubs that plug into the holes of a printed ground.',
    words: 'peg pin plug hole prop props railing barrier lamp post sign fence crash tyre wall trackside stand upright loose tight distance ground',
    related: ['planner-ground', 'buildings', 'building-kit'],
    body: `<ol class="help-howto">
      <li>In <b>Browse buildings</b>, open a kit of props, such as <b>Trackside props</b>, or add the ones you want with <b>Prop</b>.</li>
      <li>Tick <b>Pegs, for a ground with holes</b>. The list under it names each prop that gets pegs, how many, and the plug holes they need.</li>
      <li>In the Track Planner, choose <b>Ground</b> and set <b>Plug holes</b> to that <b>Hole diameter</b> and <b>Hole depth</b>. A new ground and a new kit already match: 3 mm wide, 5 mm deep.</li>
    </ol>
    <ul class="help-list">
      <li>Wide props have two pegs, so that they cannot turn. A lamp or a sign on one post has one.</li>
      <li>For two pegs, set <b>Distance between holes</b> on the ground near the distance in the list. The holes are spread evenly along the edge, so they come out a little closer or wider: the panel says how far. Type that number in <b>Distance between two pegs, 0 as usual</b>. A sign on two posts has its pegs under the posts, and keeps its own distance.</li>
      <li>In a bend the distance changes a little. Give the pegs more looseness there, or use a prop with one peg.</li>
      <li>Most props print lying down, the pegs in one piece with them. A crash barrier, a tyre wall, a pit wall, a retaining wall, a planter and the starter’s rostrum print standing: they get loose pegs, to glue into the hole under them.</li>
      <li><b>Peg thickness</b>, <b>Peg length</b> and <b>Looseness of the pegs</b> are real sizes and stay the same at every scale. A foot that is too small for a peg is named in the list.</li>
      <li>Things that only stand about, such as a drum, a cone or a chair, have no pegs.</li>
    </ul>`,
  },
  {
    id: 'building-kit',
    title: 'Printing a building kit',
    note: 'The parts print flat and go together with glue. Test the fit first, then export the kit.',
    words: 'export kit print glue colours filament multicolour ams mmu joint clearance thickness fit test plate 3mf readme check thin narrow mid-air support overlap',
    related: ['buildings', 'plate', 'export'],
    body: `<ol class="help-howto">
      <li>In <b>Browse buildings</b>, open <b>Fit test</b> and print it. It shows which <b>Joint clearance</b> suits your printer.</li>
      <li>Look at <b>On the plate</b> to see how each part lies.</li>
      <li>Under <b>Printing</b>, choose <b>Check for printing</b>. It looks at each part in layers, as a slicer does, and lists bits narrower than the <b>Thinnest wall</b>, islands that start in mid-air, and parts that run into each other. Choose a finding to pick its part.</li>
      <li>Choose <b>Export kit</b>: a ZIP with the STLs, a 3MF with everything laid out, and a README with the steps.</li>
    </ol>
    <ul class="help-list">
      <li><b>Thickness</b> sets how thick each kind of part prints.</li>
      <li><b>Colours on a plate</b> sorts the 3MF for a printer with one, two or four filaments. It says how many plates that takes, and the README lists the colours of each.</li>
      <li>A wall, base or roof longer than your plate is cut into pieces that join like a puzzle.</li>
    </ul>`,
  },
] satisfies HelpArticle[];
