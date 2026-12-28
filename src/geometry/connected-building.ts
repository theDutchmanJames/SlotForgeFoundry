// Attached rectangular volumes, with persistent section IDs and independent roofs.
// All coordinates are derived from attachments; a join is an open connection, not two closed kits.
import polygonClipping from 'polygon-clipping';
import { kitShapes } from './kit-shapes.ts';
import { hasFlatFrame, hasSash, shellSash, SHELL_FINISH_DEFAULTS, SHELL_OPENING_KEYS, SHELL_TEXTURE_DEFAULTS, checkShellFinish, checkShellOpening, checkShellTexture, finishShellWall, shellExtras, shellFrame, shellHole, trimOf } from './shell-details.ts';
import { checkShellTrims, shellTrims } from './trim-shell.ts';
import { edgedRoof } from './trim-roof.ts';
import { trimsOut, type TrimStrip } from './trim-strips.ts';
import { SHELL_DETAIL_DEFAULTS, checkShellDetail, dressPanel, feltRoof, shellStones } from './shell-trim.ts';
import type { RoofEdge, ShellDetail } from './shell-trim.ts';
import { breakShellWall, buildShellHeaps, checkShellBreaks, inZone, keptWhole, shellHeaps, type BreakRoom, type ShellBreak, type ShellHeap } from './shell-breaks.ts';
import { DETAIL } from './detail-sizes.ts';
import { overOf, sideOf, underOf } from './opening-shapes.ts';
import { checkFloor, floorFinish } from './building-texture.ts';
import { patternOf } from './textures/registry.ts';
import type { Finish, KeepOut, TextureSettings } from './building-texture.ts';
import type { ShellOpening, ShellWall } from './shell-details.ts';
import type { PlateSize } from './drive-through.ts';
import { LEAST, THICKNESS_RANGE, kindThickness } from './thickness.ts';
import type { KitPart } from './building.ts';
import type { CrossSection, Deletable, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

/** A section of a connected building, checked. */
export interface Section extends Finish {
  id: string;
  name: string;
  parent: string | null;
  side: string;
  offset: number;
  width: number;
  depth: number;
  height: number;
  roofType: string;
  pitch: number;
  ridge: string;
  rises: string;
  overhang: number;
  /** Its floor, or '' for the same as the rest of the building. */
  floorTexture: string;
  openings: ShellOpening[];
  /** Trim strips and raised panels; not there without any. */
  trims?: TrimStrip[];
  /** Broken pieces of its walls; not there without any. */
  damage?: ShellBreak[];
}
/** A connected building (kind 'sections'), checked. */
export interface Connected extends TextureSettings, ShellDetail {
  kind: 'sections';
  baseHeight: number;
  wall: number;
  roof: number;
  play: number;
  floorTexture: string;
  sections: Section[];
}
/** Where a section attaches and how big it is: what its place is found from. */
export interface Attached {
  id: string;
  parent: string | null;
  side: string;
  offset: number;
  width: number;
  depth: number;
}
/** A section's box in the plan. */
export interface Placed {
  x: number;
  y: number;
  width: number;
  depth: number;
}
/** A section placed, with its roof. */
export interface Roofed extends Placed {
  height: number;
  pitch: number;
  roofType: string;
  ridge: string;
  rises: string;
}
/** A section placed: its settings and its corner in the plan. */
export type PlacedSection = Section & { x: number; y: number };
/** A wall of a section: its frame, name and far end. */
export interface SectionWall extends ShellWall {
  name: string;
  end: Vec2;
}
/** A part that lies on the plate turned by `lie`. */
type LyingPart = KitPart & { lie: Vec3 };

kindThickness('sections', { sill: 3, lintel: 4, frame: 2, door: 1.2, shutter: 1.2 });
/** The groove the walls stand in, in the base: 2 mm, or half through a thinner base. */
const grooveDepth = (b: { baseHeight: number }) => Math.min(2, b.baseHeight / 2);
export const SECTION_DEFAULTS = Object.freeze({ id: 's1', name: 'Main hall', parent: null, side: 'back', offset: 0, width: 220, depth: 120, height: 80, roofType: 'gable', pitch: 25, ridge: 'width', rises: 'back', overhang: 4, ...SHELL_FINISH_DEFAULTS, floorTexture: '', openings: [] });
export const CONNECTED_DEFAULTS = Object.freeze({ kind: 'sections', baseHeight: 6, wall: 3, roof: 3, play: 0.2, ...SHELL_TEXTURE_DEFAULTS, ...SHELL_DETAIL_DEFAULTS, floorTexture: 'plain', sections: [SECTION_DEFAULTS, { ...SECTION_DEFAULTS, id: 's2', name: 'Wing', parent: 's1', width: 100, depth: 100, height: 60, roofType: 'slope', rises: 'front' }] });
export const SIDES = ['front', 'right', 'back', 'left'];
export function sectionPositions<S extends Attached>(b: { readonly sections: readonly S[] }) {
  const placed: (S & { x: number; y: number })[] = [];
  for (const s of b.sections) {
    const p = placed.find(p => p.id === s.parent);
    const [x, y] = !p ? [0, 0] : s.side === 'front' ? [p.x + s.offset, p.y - s.depth] : s.side === 'back' ? [p.x + s.offset, p.y + p.depth] : s.side === 'left' ? [p.x - s.width, p.y + s.offset] : [p.x + p.width, p.y + s.offset];
    placed.push({ ...s, x, y });
  }
  return placed;
}
export const sectionRect = (s: Placed, pad = 0): Ring => [[s.x - pad, s.y - pad], [s.x + s.width + pad, s.y - pad], [s.x + s.width + pad, s.y + s.depth + pad], [s.x - pad, s.y + s.depth + pad]];
export function connectedOutline(b: { readonly sections: readonly Attached[] }, pad = 0) {
  const union = polygonClipping.union(...(sectionPositions(b).map(s => [sectionRect(s, pad)]) as [Ring[], ...Ring[][]]));
  if (union.length !== 1 || union[0].length !== 1) throw Error('Sections must form one connected building without an enclosed courtyard.');
  return union[0][0].slice(0, -1);
}
export function sectionWalls(s: Placed) {
  const pts = sectionRect(s);
  return pts.map((a, i): SectionWall => {
    const end = pts[(i + 1) % 4], length = Math.hypot(end[0] - a[0], end[1] - a[1]);
    const dir: Vec2 = [(end[0] - a[0]) / length, (end[1] - a[1]) / length];
    return { id: SIDES[i], name: SIDES[i][0].toUpperCase() + SIDES[i].slice(1), a, end, length, dir, inward: [-dir[1], dir[0]] };
  });
}
// Contacts are expressed in each wall's own left-to-right coordinate, including partial joins.
export function sectionContacts<S extends Attached>(b: { readonly sections: readonly S[] }, index: number) {
  const placed = sectionPositions(b), s = placed[index], contacts: { wall: string; lo: number; hi: number; other: S & { x: number; y: number } }[] = [];
  for (const other of placed) {
    if (s.id === other.id) continue;
    for (const w of sectionWalls(s)) {
      const axis = w.dir[0] ? 0 : 1, normal = 1 - axis;
      const border = w.a[normal];
      const opposite = normal === 0 ? (w.inward[0] > 0 ? other.x + other.width : other.x) : (w.inward[1] > 0 ? other.y + other.depth : other.y);
      if (Math.abs(border - opposite) > 1e-7) continue;
      const start = axis === 0 ? other.x : other.y, end = start + (axis === 0 ? other.width : other.depth);
      const u = [(start - w.a[axis]) * w.dir[axis], (end - w.a[axis]) * w.dir[axis]].sort((a,b) => a-b);
      const lo = Math.max(0, u[0]), hi = Math.min(w.length, u[1]);
      if (hi - lo > 1e-7) contacts.push({ wall: w.id, lo, hi, other });
    }
  }
  return contacts;
}
// Each plane is z = ax + by + c relative to the base top. A roof is their lower envelope.
export function sectionRoofPlanes(s: Roofed) {
  const t = Math.tan(s.pitch * Math.PI / 180), H = s.height;
  const planes: Record<string, Vec3> = { front: [0, t, H - t*s.y], back: [0, -t, H + t*(s.y+s.depth)], left: [t, 0, H - t*s.x], right: [-t, 0, H + t*(s.x+s.width)] };
  const keys = s.roofType === 'flat' ? [] : s.roofType === 'slope' ? [({back:'front',front:'back',right:'left',left:'right'} as Record<string, string>)[s.rises]] : s.roofType === 'gable' ? (s.ridge === 'width' ? ['front','back'] : ['left','right']) : ['front','back','left','right'];
  return keys.length ? keys.map(id => ({ id, p: planes[id] })) : [{ id: 'flat', p: [0,0,H] as Vec3 }];
}
export const sectionTop = (s: Roofed, x: number, y: number) => Math.min(...sectionRoofPlanes(s).map(({p:[a,b,c]}) => a*x+b*y+c));
/**
 * Where a wall opens into another section, in the wall's own frame (along it, up): from below the floor to
 * the other section's roof over the join, its ridge and hips included. The wall above it stands outside.
 */
export function joinOutline(w: { a: Vec2; dir: Vec2 }, c: { lo: number; hi: number; other: Roofed }, floor: number): Ring {
  const n = 64, up: Vec2[] = [];
  for (let k = 0; k <= n; k++) {
    const u = c.lo + ((c.hi - c.lo) * k) / n;
    up.push([u, floor + sectionTop(c.other, w.a[0] + w.dir[0] * u, w.a[1] + w.dir[1] * u)]);
  }
  // Along the foot, then back along the roof: counter-clockwise in (along, up).
  return [[c.lo, floor - 5], [c.hi, floor - 5], ...up.reverse()];
}
const keysOnly = (o: unknown, defaults: object, what: string) => { if (!o || typeof o !== 'object' || Array.isArray(o) || Object.keys(o).some(k => !Object.hasOwn(defaults,k))) throw Error('Unknown or invalid ' + what + ' setting.'); };
const range = (v: number, a: number, z: number, label: string) => { if (!Number.isFinite(v) || v < a || v > z) throw Error(label + ' must be between ' + a + ' and ' + z + ' mm.'); };
// any: the connected building's saved settings, checked here
export function validateConnected(input: any): Connected {
  keysOnly(input, { ...CONNECTED_DEFAULTS, roofEdge: 0 }, 'connected building');
  const b = { ...CONNECTED_DEFAULTS, ...input };
  if (b.kind !== 'sections') throw Error('Invalid connected building kind.');
  for (const [key,lo,hi] of [['baseHeight',THICKNESS_RANGE[0],20],['wall',...THICKNESS_RANGE],['roof',...THICKNESS_RANGE],['play',0.1,0.5]] as [string, number, number][]) range(b[key],lo,hi,key);
  checkShellTexture(b);
  checkShellDetail(b);
  b.floorTexture = checkFloor(b.floorTexture);
  if (!Array.isArray(b.sections) || !b.sections.length || b.sections.length > 8) throw Error('Use between one and eight connected sections.');
  const ids = new Set();
  // any: a section as saved, checked here
  b.sections = b.sections.map((input: any,i: number) => {
    keysOnly(input, { ...SECTION_DEFAULTS, trims: 0, damage: 0 }, 'section');
    const s = { ...SECTION_DEFAULTS, ...input };
    if (!/^s[1-9]\d{0,5}$/.test(s.id) || ids.has(s.id)) throw Error('Sections need unique persistent IDs.');
    if (typeof s.name !== 'string' || !s.name.trim() || s.name.length > 60) throw Error('Give each section a name of 1–60 characters.');
    if (i === 0 ? s.parent !== null : !ids.has(s.parent)) throw Error('Attach each section to an earlier section. The first section is the root.');
    ids.add(s.id);
    for (const [key,lo,hi] of [['width',LEAST,600],['depth',LEAST,600],['height',LEAST,300],['offset',0,600],['overhang',0,12]] as [string, number, number][]) range(s[key],lo,hi,s.name+' '+key);
    if (!Number.isFinite(s.pitch) || s.pitch < 5 || s.pitch > 60) throw Error('Roof pitch must be 5–60 degrees.');
    if (!SIDES.includes(s.side) || !SIDES.includes(s.rises) || !['width','depth'].includes(s.ridge) || !['flat','slope','gable','hip'].includes(s.roofType)) throw Error('Choose valid attachment and roof options.');
    if (s.floorTexture !== '') s.floorTexture = checkFloor(s.floorTexture);
    if (!Array.isArray(s.openings) || s.openings.length > 64) throw Error('Use at most 64 openings per section.');
    return { ...s, ...checkShellFinish(s, SIDES, s.height, ' of ' + s.name) };
  });
  const placed = sectionPositions<Section>(b);
  // Wall kept beside an opening, below the eaves and by a connection: twice the
  // wall, at most 6 mm; and the shared wall of a connection, 20 mm at 3 mm walls.
  const keep = Math.min(6, Math.max(LEAST, 2 * b.wall)), shared = Math.round(Math.min(20, 2 * (b.wall + keep) + 2) * 100) / 100, corner = Math.round((b.wall + keep) * 100) / 100;
  for (let i=0;i<placed.length;i++) {
    const s = placed[i], parent = placed.find(p => p.id === s.parent);
    if (parent) {
      const horizontal = ['front','back'].includes(s.side);
      if (s.offset + (horizontal ? s.width : s.depth) > (horizontal ? parent.width : parent.depth) + 1e-7) throw Error(s.name + ' must fit along its parent edge. Reduce its size or attachment offset.');
    }
    for (const o of placed.slice(i+1)) {
      const dx = Math.min(s.x+s.width,o.x+o.width)-Math.max(s.x,o.x), dy = Math.min(s.y+s.depth,o.y+o.depth)-Math.max(s.y,o.y);
      if (dx > 1e-7 && dy > 1e-7) throw Error(s.name + ' overlaps ' + o.name + '. Move the attachment or resize a section.');
      if ((Math.abs(dx)<1e-7 && dy>1e-7 && dy<shared) || (Math.abs(dy)<1e-7 && dx>1e-7 && dx<shared)) throw Error('An incidental connection needs at least ' + shared + ' mm of shared wall.');
    }
    const walls = sectionWalls(s), contacts = sectionContacts(b,i);
    // any: an opening as saved, checked here
    b.sections[i].openings = s.openings.map((o: any) => {
      keysOnly(o,Object.fromEntries(SHELL_OPENING_KEYS.map(k=>[k,0])),'opening');
      const w = walls.find(w => w.id===o.wall);
      if (!w || !['door','window'].includes(o.type) || ![o.at,o.width,o.height,o.type==='door'?0:o.sill].every(Number.isFinite) || o.width<LEAST || o.height<LEAST || o.sill<0) throw Error('Choose a wall and positive opening dimensions.');
      const p = checkShellOpening({...o,sill:o.type==='door'?0:o.sill}, s.name+' '+w.id+' wall');
      // A frame reaches past the sides and top of its opening: it keeps the same room.
      const t = trimOf(p), lo = p.at-p.width/2-t-sideOf(p), hi=p.at+p.width/2+t+sideOf(p);
      if (lo<corner || hi>w.length-corner) throw Error(s.name+': keep openings'+(t?' and their frames':'')+(p.shutters && !p.shut?' and shutters':'')+(p.boxed?' and window boxes':'')+' '+corner+' mm from corners.');
      if (p.sill+p.height+t+overOf(p)>s.height-keep+(p.lintel?Math.min(4,keep):0)) throw Error(s.name+': keep openings'+(t?' and their frames':'')+' '+keep+' mm below the eaves'+(p.lintel?', their lintels 2 mm':'')+'.');
      if (contacts.some(c=>c.wall===p.wall && hi>c.lo-keep && lo<c.hi+keep)) throw Error(s.name+': this wall connects to another section. Keep openings at least '+keep+' mm clear of the connection.');
      return p;
    });
    b.sections[i].openings.forEach((o: ShellOpening,j: number,all: ShellOpening[])=>all.slice(j+1).forEach(p=>{
      const t = trimOf(o)+trimOf(p);
      if(o.wall===p.wall && Math.abs(p.at-o.at)-(p.width+o.width)/2-sideOf(o)-sideOf(p)<keep+t && Math.max(p.sill-o.sill-o.height-overOf(o)-underOf(p),o.sill-p.sill-p.height-overOf(p)-underOf(o))<keep+t) throw Error('Keep openings'+(t?' and their frames':'')+' at least '+keep+' mm apart.');
    }));
  }
  placed.forEach((s,i)=>{
    const trims=checkShellTrims(s.trims,sectionWalls(s),b.sections[i].openings,s.height,' of '+s.name,wall=>joinedAt(b,i,wall));
    if(trims) b.sections[i].trims=trims; else delete b.sections[i].trims;
    const damage=checkShellBreaks(s.damage,sectionWalls(s),b.sections[i],b,' of '+s.name,breakRoom(b,i));
    if(damage) b.sections[i].damage=damage; else delete b.sections[i].damage;
  });
  const outline=connectedOutline(b), xs=outline.map(p=>p[0]), ys=outline.map(p=>p[1]);
  if(Math.max(...xs)-Math.min(...xs)>1800 || Math.max(...ys)-Math.min(...ys)>1800) throw Error('Keep the whole building within 1800 × 1800 mm.');
  return b;
}
/** What a break leaves whole in a section's walls: the corner stones, and where another section stands. */
const breakRoom=(b: Connected,i: number): BreakRoom=>({wall:b.wall,quoins:b.quoins,joined:wall=>joinedAt(b,i,wall)});
/** What of a section's wall a break leaves whole. */
export function connectedKept(b: Connected,i: number,wall: string) {
  const s=sectionPositions(b)[i];
  return keptWhole(s,sectionWalls(s).find(w=>w.id===wall)!,breakRoom(b,i)); // a wall of its own, from editWalls()
}
/** The rubble at the foot of its walls. */
export function connectedHeaps(b: Connected): ShellHeap[] {
  return shellHeaps(sectionPositions(b).map(s=>{ const walls=sectionWalls(s); return {level:s,floor:b.baseHeight,walls,feet:walls}; }));
}
/** Where other sections stand against a wall of one, [u0, z0, u1, z1] from the floor: up to over their roofs there. */
function joinedAt(b: Connected, i: number, wall: string) {
  const w=sectionWalls(sectionPositions(b)[i]).find(w=>w.id===wall)!;
  return sectionContacts(b,i).filter(c=>c.wall===wall).map(c=>[c.lo,-20,c.hi,Math.max(...Array.from({length:17},(_,k)=>{ const u=c.lo+(c.hi-c.lo)*k/16; return sectionTop(c.other,w.a[0]+w.dir[0]*u,w.a[1]+w.dir[1]*u); }))+2*b.roof+2]);
}
/**
 * Whether a section's wall is all taken up by the sections beside it: joined
 * to them along its whole length and nowhere higher than their roofs, on its
 * outside face and its inside one. Such a wall is not built.
 */
export function wallCovered(b: Connected, index: number, wallId: string) {
  const s = sectionPositions(b)[index], w = sectionWalls(s).find(w => w.id === wallId)!; // safe: the one caller passes each of SIDES, the ids of sectionWalls()
  const contacts = sectionContacts(b, index).filter(c => c.wall === wallId).sort((p, q) => p.lo - q.lo);
  let reach = 0;
  for (const c of contacts) { if (c.lo > reach + 1e-7) return false; reach = Math.max(reach, c.hi); }
  if (reach < w.length - 1e-7) return false;
  // The tops are the lowest of planes: sampled closely, both faces, along each join.
  const N = 64;
  for (const c of contacts)
    for (let k = 0; k <= N; k++) {
      const u = c.lo + (c.hi - c.lo) * k / N;
      for (const n of [0, b.wall]) {
        if (n && (u < b.wall || u > w.length - b.wall)) continue;
        const p: Vec2 = [w.a[0] + w.dir[0] * u + w.inward[0] * n, w.a[1] + w.dir[1] * u + w.inward[1] * n];
        if (sectionTop(s, ...p) > sectionTop(c.other, ...p) + 1e-6) return false;
      }
    }
  return true;
}
// any: as validateConnected()
export function connectedLayout(input: any) {
  const b=validateConnected(input);
  return {building:b,storeys:[],doors:[],parts:[{id:'base',name:'Connected base',role:'buildingBase'},...b.sections.flatMap((s,i)=>[...SIDES.filter(w=>!wallCovered(b,i,w)).map(w=>({id:s.id+'-'+w,name:s.name+' '+w+' wall',role:'wall'})),...s.openings.flatMap((o,i)=>hasFlatFrame(o)||hasSash(o)?[{id:s.id+(hasFlatFrame(o)?'-frame-':'-sash-')+(i+1),name:s.name+' '+(o.type==='door'?'door':'window')+' '+(i+1)+(hasFlatFrame(o)?' frame':' sash'),role:'frame'}]:[]),...sectionRoofPlanes({...s,x:0,y:0}).map(p=>({id:s.id+'-roof-'+p.id,name:s.name+' roof '+p.id,role:'roof'}))]),...connectedHeaps(b).map(({id,name})=>({id,name,role:'wall'}))]};
}
// any: as validateConnected()
export function addSection(input: any, parentIndex: number, side='back') {
  const b=validateConnected(input), p=b.sections[parentIndex];
  if(!p) throw Error('Select a section to attach to.');
  const id='s'+(Math.max(...b.sections.map(s=>Number(s.id.slice(1))))+1);
  const s={...SECTION_DEFAULTS,id,name:'Section '+id.slice(1),parent:p.id,side,width:Math.min(100,p.width),depth:Math.min(100,p.depth),height:p.height,roofType:'flat',openings:[]};
  return validateConnected({...b,sections:[...b.sections,s]});
}
// any: as validateConnected()
export function removeSection(input: any,index: number) {
  if(index===0) throw Error('Keep the main section.');
  const removed=new Set([input.sections[index]?.id]);
  for(const s of input.sections) if(removed.has(s.parent)) removed.add(s.id);
  return validateConnected({...input,sections:input.sections.filter((s: any)=>!removed.has(s.id))});
}

// any: as validateConnected()
export function buildConnected(wasm: Wasm,input: any,plate: PlateSize | null=null) {
  const b=validateConnected(input), sections=sectionPositions(b), temp: Deletable[]=[], result: KitPart[]=[];
  const own: Own=s=>(temp.push(s),s), {poly,box,sweep}=kitShapes(wasm,own), Manifold=wasm.Manifold;
  const trim=(s: Manifold,n: Vec3,off: number)=>own(s.trimByPlane(n,off/Math.hypot(...n)));
  const room=plate?[plate.width-2*(plate.margin??0),plate.depth-2*(plate.margin??0)]:[Infinity,Infinity];
  if(room.some(n=>n<40 || Number.isNaN(n))) throw Error('Use a print plate with at least 40 mm usable width and depth.');
  const cap=(solid: Manifold,s: Roofed,extra=0)=>{
    for(const {p:[a,c,d]} of sectionRoofPlanes(s)) solid=trim(solid,[a,c,-1],-(b.baseHeight+d+extra));
    return solid;
  };
  const tiles=(solid: Manifold,{loose=[],...part}: Omit<LyingPart, 'solid'> & {loose?: Parameters<typeof inZone>[1][]})=>{
    // Cut in print coordinates, so a steep roof really fits, not merely its XY projection.
    const lie=part.lie, flat=own(solid.rotate(lie)), bb=flat.boundingBox(), dx=bb.max[0]-bb.min[0],dy=bb.max[1]-bb.min[1];
    const nx=plate?Math.max(1,Math.ceil(dx/room[0])):1, ny=plate?Math.max(1,Math.ceil(dy/room[1])):1, pieces: Manifold[]=[];
    for(let x=0;x<nx;x++) for(let y=0;y<ny;y++) {
      const chunk=own(flat.intersect(box(bb.min[0]+x*dx/nx,bb.min[1]+y*dy/ny,bb.min[2]-1,bb.min[0]+(x+1)*dx/nx,bb.min[1]+(y+1)*dy/ny,bb.max[2]+1)));
      for(const piece of chunk.decompose()) {
        own(piece);
        if(piece.volume()<=0.001) continue;
        // What a cut leaves loose in a hole is no part.
        const back=piece.rotate(lie.map(n=>-n) as Vec3);
        if(loose.some(z=>inZone(back,z))) back.delete(); else pieces.push(back);
      }
    }
    pieces.forEach((solid,i)=>result.push({...part,solid,id:part.id+(pieces.length>1?'-'+(i+1):''),name:part.name+(pieces.length>1?' '+(i+1)+' of '+pieces.length:'')}));
  };
  // Where a join takes away the end of a wall, the wall meeting it there is still
  // cut at 45° for a corner that is gone: the walls touch along an edge and leave a
  // notch. The walls of the building should make one ring round its outline; each
  // gap in it is filled, as part of the wall it lies against, as high as the lower
  // of the roofs over it (above that the wall the join left closes it already).
  function wallFills(sections: PlacedSection[]) {
    const out=new Map<string, Manifold[]>(), feet: { s: PlacedSection; w: SectionWall; foot: CrossSection }[]=[];
    sections.forEach((s,i)=>{
      const pts=sectionRect(s), inner=sectionRect(s,-b.wall), contacts=sectionContacts(b,i);
      sectionWalls(s).forEach((w,k)=>{
        let foot=poly([pts[k],pts[(k+1)%4],inner[(k+1)%4],inner[k]]);
        const at=(u: number,v: number): Vec2=>[w.a[0]+w.dir[0]*u+w.inward[0]*v,w.a[1]+w.dir[1]*u+w.inward[1]*v];
        for(const c of contacts.filter(c=>c.wall===w.id)) foot=own(foot.subtract(poly([at(c.lo,-0.01),at(c.hi,-0.01),at(c.hi,b.wall+0.01),at(c.lo,b.wall+0.01)])));
        feet.push({s,w,foot});
      });
    });
    const outline=poly(connectedOutline(b));
    const ring=own(outline.subtract(own(outline.offset(-b.wall,'Miter',2))));
    const gaps=own(ring.subtract(own(wasm.CrossSection.union(feet.map(f=>f.foot)))));
    if(gaps.isEmpty()) return out;
    for(const s of sections) {
      for(const piece of own(gaps.intersect(poly(sectionRect(s)))).decompose()) {
        own(piece);
        if(piece.area()<0.05) continue;
        // The wall of this section it lies against the most.
        let best: (typeof feet)[number] | null=null, most=0;
        for(const f of feet) if(f.s===s) { const touch=own(own(f.foot.offset(0.05,'Miter',2)).intersect(piece)).area(); if(touch>most) { most=touch; best=f; } }
        if(!best) continue;
        let solid=own(own(piece.extrude(1900)).translate([0,0,b.baseHeight-grooveDepth(b)]));
        // Under every roof it reaches, the lower one is the one it stops at.
        const box2=piece.bounds();
        for(const o of sections) if(box2.max[0]>=o.x-b.wall && box2.min[0]<=o.x+o.width+b.wall && box2.max[1]>=o.y-b.wall && box2.min[1]<=o.y+o.depth+b.wall) solid=cap(solid,o);
        const id=s.id+'-'+best.w.id;
        out.set(id,[...(out.get(id)??[]),solid]);
      }
    }
    return out;
  }
  try {
    const roofs: LyingPart[]=[], dressed: ((p: Manifold)=>Manifold)[]=[];
    for(const s of sections) {
      const planes=sectionRoofPlanes(s), oh=s.overhang;
      for(const face of planes) {
        const [a,c,d]=face.p, thick=b.roof*Math.hypot(a,c,1);
        let panel=box(s.x-oh,s.y-oh,0,s.x+s.width+oh,s.y+s.depth+oh,2000);
        panel=trim(panel,[-a,-c,1],b.baseHeight+d);
        panel=trim(panel,[a,c,-1],-(b.baseHeight+d+thick));
        // Equal-pitch panels meet at mitred ridges/hips with no overlap.
        for(const other of planes) if(other!==face) {
          const [u,v,w]=other.p;
          panel=trim(panel,[u-a,v-c,0],d-w);
        }
        // Eaves stop at adjoining footprints; the higher wall closes the step in the roof.
        for(const o of sections) if(o.id!==s.id) panel=own(panel.subtract(box(o.x,o.y,-1,o.x+o.width,o.y+o.depth,2001)));
        for(const r of roofs) panel=own(panel.subtract(r.solid));
        // A corner of the eaves cut loose by the roof beside it lies under that
        // roof: the panel is the piece over its section, one part as laid out.
        const bodies=panel.decompose().map(own);
        if(bodies.length>1) panel=bodies.reduce((p,q)=>q.volume()>p.volume()?q:p);
        const deg=Math.atan(Math.hypot(a,c))*180/Math.PI;
        // Its texture and tiles go on once the walls and the other roofs are cut to the plain panel.
        let dress=(p: Manifold)=>p;
        if(planes.length===1 && !a && !c) { if(b.felt) dress=p=>feltRoof(wasm,own,p,b.roof,b); }
        else if(b.roofTexture!=='plain' || b.ridgeTiles) {
          // Where it meets each other panel: the line the two planes share, drawn past the section both ways.
          const edges=planes.filter(o=>o!==face).map(({p:[u,v,z]}): RoofEdge=>{
            const l=Math.hypot(u-a,v-c), inward: Vec2=[(u-a)/l,(v-c)/l], off=(d-z)/l, mid=[s.x+s.width/2,s.y+s.depth/2];
            // The point of the line nearest the middle of the section.
            const by=off-(mid[0]*inward[0]+mid[1]*inward[1]), o: Vec2=[mid[0]+inward[0]*by,mid[1]+inward[1]*by];
            return {p:[o[0]-inward[1]*900,o[1]+inward[0]*900],q:[o[0]+inward[1]*900,o[1]-inward[0]*900],inward};
          });
          dress=p=>dressPanel(wasm,own,p,{top:[a,c,b.baseHeight+d+thick],eave:[a>0?s.x-oh:s.x+s.width+oh,c>0?s.y-oh:s.y+s.depth+oh],edges:b.ridgeTiles?edges:[],thick:b.roof},b);
        }
        const plain=dress, outline=poly([[s.x-oh,s.y-oh],[s.x+s.width+oh,s.y-oh],[s.x+s.width+oh,s.y+s.depth+oh],[s.x-oh,s.y+s.depth+oh]]);
        dressed.push(b.roofEdge ? p=>edgedRoof(own,plain(p),outline,b.roofEdge!) : dress);
        roofs.push({solid:panel,id:s.id+'-roof-'+face.id,name:s.name+' roof '+face.id,role:'roof',lie:c?[-Math.sign(c)*deg,0,0]:[0,Math.sign(a)*deg,0],apart:[0,0,35]});
      }
    }
    const wallParts: (LyingPart & {loose?: Parameters<typeof inZone>[1][]})[]=[], frames: LyingPart[]=[];
    const fills=wallFills(sections);
    for(let i=0;i<sections.length;i++) {
      const s=sections[i], pts=sectionRect(s), inner=sectionRect(s,-b.wall), contacts=sectionContacts(b,i);
      for(const [k,w] of sectionWalls(s).entries()) {
        const j=(k+1)%4;
        let solid=cap(own(own(poly([pts[k],pts[j],inner[j],inner[k]]).extrude(1900)).translate([0,0,b.baseHeight-grooveDepth(b)])),s);
        for(const contact of contacts.filter(c=>c.wall===w.id)) {
          const cut=sweep([[contact.lo,-10],[contact.hi,-10],[contact.hi,1900],[contact.lo,1900]],[...w.dir,0],[0,0,1],[...w.a,0],[...w.inward,0],-0.01,b.wall+0.01);
          // The higher wall starts at the lower roof's underside. Its vertical face meets
          // the roof's full edge thickness, rather than touching only along a fragile line.
          solid=own(solid.subtract(cap(cut,contact.other)));
        }
        for(const o of s.openings.filter(o=>o.wall===w.id)) {
          const z0=b.baseHeight+(o.type==='door'?-grooveDepth(b)-0.01:o.sill), z1=b.baseHeight+o.sill+o.height;
          solid=own(solid.subtract(o.shape&&o.shape!=='square'?shellHole(wasm,own,o,w,b.baseHeight,b.wall,sweep):sweep([[o.at-o.width/2,z0],[o.at+o.width/2,z0],[o.at+o.width/2,z1],[o.at-o.width/2,z1]],[...w.dir,0],[0,0,1],[...w.a,0],[...w.inward,0],-1,b.wall+1)));
        }
        // The texture, clear of the openings, their frames and the joins to other sections; up to the ridge.
        const rise=s.roofType==='flat'?0:Math.tan(s.pitch*Math.PI/180)*Math.max(s.width,s.depth);
        // A texture only cuts grooves: where it would leave nothing of the wall (its joints all
        // kept clear, as on a wall joined along its length, come back empty), the wall stays plain.
        // Kept clear only where it opens into the other section, up to that section's roof: the wall
        // standing above a lower section's roof keeps its texture.
        const joins=contacts.filter(c=>c.wall===w.id).map((c): KeepOut=>({poly:joinOutline(w,c,b.baseHeight),grow:1}));
        const finished=finishShellWall(wasm,own,solid,w,{floor:b.baseHeight,top:b.baseHeight+s.height+rise,wall:b.wall,openings:s.openings.filter(o=>o.wall===w.id),avoidOutlines:joins},b,s);
        if(!(finished.isEmpty() && !solid.isEmpty())) solid=finished;
        // On a building of stone or brick, a wing of planks or metal goes without them.
        const bare=(t: string)=>['planks','boards','timber','metal'].includes(t) || !!patternOf('wall',t)?.bare;
        if(b.quoins && !(bare(s.wallTexture) && b.sections.some(q=>!bare(q.wallTexture)))) {
          // A corner another section stands at, or close by, is not free: no stones on it.
          const near=DETAIL.quoinLong+1, all=sectionWalls(s);
          const held=(q: string,end: number)=>contacts.some(c=>c.wall===q && (end?c.hi>all.find(x=>x.id===q)!.length-near:c.lo<near));
          const turns=[held(w.id,0)||held(all[(k+3)%4].id,1)?null:90,held(w.id,1)||held(all[j].id,0)?null:90];
          const drop=s.roofType==='flat'?0:DETAIL.quoinOut*Math.tan(s.pitch*Math.PI/180)+0.05;
          solid=shellStones(wasm,own,solid,w,{floor:b.baseHeight,top:b.baseHeight+s.height-drop,wall:b.wall,openings:s.openings.filter(o=>o.wall===w.id),turns,quoins:true},b,s);
        }
        if(s.trims) {
          // Round a corner only where no other section stands at it.
          const near=2, all=sectionWalls(s), held=(q: string,end: number)=>contacts.some(c=>c.wall===q && (end?c.hi>all.find(x=>x.id===q)!.length-near:c.lo<near));
          const turns=[held(w.id,0)||held(all[(k+3)%4].id,1)?null:90,held(w.id,1)||held(all[j].id,0)?null:90];
          const drop=s.roofType==='flat'?0:trimsOut(s.trims)*Math.tan(s.pitch*Math.PI/180)+0.05;
          solid=shellTrims(wasm,own,solid,w,{floor:b.baseHeight,height:s.height,wall:b.wall,openings:s.openings.filter(o=>o.wall===w.id),trims:s.trims,turns,quoins:b.quoins,drop,blocked:joinedAt(b,i,w.id)},b,s,sweep);
        }
        solid=shellExtras(wasm,own,solid,w,{floor:b.baseHeight,wall:b.wall,openings:s.openings.filter(o=>o.wall===w.id)},b,s,sweep);
        for(const fill of fills.get(s.id+'-'+w.id)??[]) solid=own(solid.add(fill));
        for(const r of roofs) solid=own(solid.subtract(r.solid));
        const broken=breakShellWall(wasm,own,solid,w,b.baseHeight,s,b,breakRoom(b,i),sweep);
        solid=broken.solid;
        const lie: Vec3=w.inward[1]>0?[-90,0,0]:w.inward[1]<0?[90,0,0]:w.inward[0]>0?[0,90,0]:[0,-90,0];
        wallParts.push({solid,loose:broken.loose,id:s.id+'-'+w.id,name:s.name+' '+w.name.toLowerCase()+' wall',role:'wall',lie,apart:[-w.inward[0]*20,-w.inward[1]*20,8]});
        // A frame prints face up, like its wall, glued on round its opening.
        s.openings.forEach((o,n)=>{
          if(o.wall!==w.id || !(hasFlatFrame(o) || hasSash(o))) return;
          // A set-back window drops into its hole from behind.
          if(o.sash) { frames.push({solid:shellSash(wasm,own,o,w,b.baseHeight,b.wall,sweep),id:s.id+'-sash-'+(n+1),name:s.name+' window '+(n+1)+' sash',role:'frame',lie,apart:[w.inward[0]*12,w.inward[1]*12,8]}); return; }
          frames.push({solid:shellFrame(o,w,b.baseHeight,{sweep,own,Manifold,wasm}),id:s.id+'-frame-'+(n+1),name:s.name+' '+(o.type==='door'?'door':'window')+' '+(n+1)+' frame',role:'frame',lie,apart:[-w.inward[0]*28,-w.inward[1]*28,8]});
        });
      }
    }
    // One base for the whole building. Grooves follow only surviving wall feet; joins have no trench.
    const outer=own(wasm.CrossSection.union(sections.map(s=>poly(sectionRect(s,3)))));
    let base=own(outer.extrude(b.baseHeight));
    const feet: CrossSection[]=[];
    for(const w of wallParts) {
      const foot=own(w.solid.slice(b.baseHeight-grooveDepth(b)/2));
      if (foot.isEmpty()) continue;
      const clearance=own(foot.offset(b.play,'Miter'));
      feet.push(clearance);
      const groove=own(own(clearance.extrude(grooveDepth(b)+0.01)).translate([0,0,b.baseHeight-grooveDepth(b)]));
      base=own(base.subtract(groove));
    }
    // A floor texture over all the sections, through the open joins between them, clear of every wall's groove;
    // a section with a floor of its own by itself.
    const lay=(over: PlacedSection[],kind: string,seed=1)=>{
      if(kind==='plain' || !over.length) return;
      let floor=own(wasm.CrossSection.union(over.map(s=>poly(sectionRect(s)))));
      if(feet.length) floor=own(floor.subtract(own(wasm.CrossSection.union(feet))));
      if(!floor.isEmpty()) base=floorFinish(wasm,own,base,floor,b.baseHeight,b,kind,seed);
    };
    const apart=(s: Section)=>!!s.floorTexture && s.floorTexture!==b.floorTexture;
    lay(sections.filter(s=>!apart(s)),b.floorTexture);
    sections.forEach((s,i)=>{ if(apart(s)) lay([s],s.floorTexture,10+i); });
    tiles(base,{id:'base',name:'Connected base',role:'buildingBase',lie:[0,0,0],apart:[0,0,-12]});
    roofs.forEach((r,i)=>{ r.solid=dressed[i](r.solid); });
    for(const p of [...wallParts,...frames,...roofs]) if(p.solid.volume()>0.001) { const {solid,...part}=p; tiles(solid,part); }
    result.push(...buildShellHeaps(wasm,own,connectedHeaps(b),b,breakRoom(b,0),result));
    return result;
  } catch(e) { result.forEach(p=>p.solid.delete()); throw e; }
  finally { temp.forEach(s=>s.delete()); }
}
