import { esc } from './ui.ts';
import { SIDES } from './geometry/connected-building.ts';
import { finishFields, readFinish, wearField } from './building-finish.ts';
import { FLOOR_TEXTURES, TEXTURE_LIMITS } from './geometry/building-texture.ts';
import { LEAST, THICKNESS_RANGE } from './geometry/thickness.ts';

/** A section of a connected building: the settings its fields show (the object itself has more). */
export interface ConnectedSection {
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
  floorTexture?: string;
  wallTexture: string;
  wallTextures?: Record<string, string>;
  lowerTexture?: string;
  lowerHeight?: number;
}
/** A connected building (kind 'sections'): the settings its fields show. */
export interface ConnectedBuilding {
  sections: ConnectedSection[];
  floorTexture?: string;
  baseHeight: number;
  wall: number;
  roof: number;
  play: number;
  textureScale: number;
  textureJoint: number;
  textureDepth: number;
  textureRelief: number;
  edgeRound: number;
  wear?: number;
}
/** The named fields of the form: selects and inputs. */
type Fields = Record<string, HTMLInputElement>;

const FOUR = SIDES.map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) }));

// Settings for the selected section. Selection itself is view state, not a geometry edit.
export function sectionFields(b: ConnectedBuilding, index: number) {
  const s=b.sections[index];
  const select=(key: string,label: string,options: readonly (readonly string[])[],value: unknown)=>`<label class="bd-row field"><span>${label}</span><select name="cs-${key}">${options.map(([id,name])=>`<option value="${esc(id)}"${id===value?' selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
  const floors=(key: string,label: string,options: readonly (readonly string[])[],value: unknown)=>select(key,esc(label),options,value).replace('<select ','<select data-texture="floor" ');
  const number=(key: string,label: string,value: number,min: number,max: number,step=1)=>`<label class="bd-row field"><span>${label}</span><span class="bd-input input-wrap"><input name="cs-${key}" type="number" value="${value}" min="${min}" max="${max}" step="${step}"><small>${key==='pitch'?'°':key==='textureScale'?'%':'mm'}</small></span></label>`;
  const kit = (list: readonly (readonly [keyof ConnectedBuilding, string, ...number[]])[]) => list.map(([k,l,a,z,t]) => number(k,l,(b[k] as number)??0,a,z,t)).join('');
  // Each block is on the section of the page it belongs to (data-bd-tab); which part they are about is chosen on top.
  const block = (tab: string, title: string, body: string) => `<div class="bd-block" data-bd-tab="${tab}"><h3>${title}</h3>${body}</div>`;
  return `<h3>Part of the building</h3><div class="bd-section-list">${b.sections.map((p,i)=>`<button type="button" data-bd-section="${i}" aria-pressed="${index===i}">${esc(p.name)}</button>`).join('')}</div>
    ${block('size', 'This part', `<label class="bd-row field"><span>Name</span><input name="cs-name" maxlength="60" value="${esc(s.name)}"></label>
    ${([['width','Width',LEAST,600],['depth','Depth',LEAST,600],['height','Wall height',LEAST,300]] as const).map(([k,l,a,z])=>number(k,l,s[k],a,z)).join('')}
    ${index?select('parent','Attached to',b.sections.slice(0,index).map(p=>[p.id,p.name]),s.parent)+select('side','On its side',FOUR.map(({id,name})=>[id,name]),s.side)+number('offset','Along that side',s.offset,0,600):'<p class="bd-hint hint">The main part: the others follow it when it changes size.</p>'}`)}
    ${block('size', 'Add a part', `<div class="bd-section-actions">${FOUR.map(({id,name})=>`<button type="button" data-bd-section-add="${id}"${b.sections.length>=8?' disabled':''}>${name}</button>`).join('')}</div><button type="button" class="sf-btn bd-wide-btn" data-bd-section-remove${index===0?' disabled':''}>Remove this part</button>
    <p class="bd-hint hint">Up to eight parts, each against a side of another. The wall they share opens into the next. Removing a part removes those attached to it; Undo restores them. Draw changes their size and place by hand.</p>`)}
    ${block('size', 'Floors', floors('floorTexture','Whole building',FLOOR_TEXTURES,b.floorTexture??'plain')+(b.sections.length>1?floors('ownFloor',s.name,[['','Same as the rest'],...FLOOR_TEXTURES],s.floorTexture??''):'')+'<p class="bd-hint hint">Cut into the top of the base, inside the walls. Each part of the building can have a floor of its own: choose the part at the top.</p>')}
    ${block('size', 'Base', kit([['baseHeight','Base height',THICKNESS_RANGE[0],20,0.1],['edgeRound','Rounded edges',...TEXTURE_LIMITS.edgeRound,0.05]]))}
    ${block('roof', 'Shape', select('roofType','Roof',[['flat','Flat'],['slope','Lean-to'],['gable','Gable'],['hip','Hip / pyramid']],s.roofType)+number('pitch','Pitch',s.pitch,5,60)+select('ridge','Ridge runs',[['width','Side to side'],['depth','Front to back']],s.ridge)+select('rises','Rises to',FOUR.map(({id,name})=>[id,name]),s.rises)+number('overhang','Overhang',s.overhang,0,12)+'<p class="bd-hint hint">Roofs of two parts meet with trimmed eaves and a step, not a valley.</p>')}
    ${block('walls', 'Foot of the walls', finishFields('cs', s, FOUR, { main: true }))}
    ${block('walls', 'Joints and wear', kit([['textureScale','Pattern size',...TEXTURE_LIMITS.textureScale,1],['textureJoint','Joint width',...TEXTURE_LIMITS.textureJoint,0.05],['textureDepth','Joint depth',...TEXTURE_LIMITS.textureDepth,0.05],['textureRelief','Uneven faces',...TEXTURE_LIMITS.textureRelief,0.05]])+wearField('cs-wear',b.wear??0))}
    ${block('print', 'Fit and joining', kit([['wall','Wall thickness',...THICKNESS_RANGE,0.1],['roof','Roof thickness',...THICKNESS_RANGE,0.1],['play','Joint clearance',0.1,0.5,0.05]])+'<p class="bd-hint hint">Panels are cut to fit the plate and laid flat, sloped roofs too. Glue the numbered pieces along their straight seams; frames print face up and are glued on round their openings.</p>')}`;
}
export function readSectionFields(form: HTMLFormElement,b: ConnectedBuilding,index: number) {
  const s={...b.sections[index], ...readFinish(form, 'cs', b.sections[index], FOUR)}, next={...b};
  for(const key of ['name','parent','side','roofType','ridge','rises'] as const) if((form.elements as unknown as Fields)['cs-'+key]) s[key]=(form.elements as unknown as Fields)['cs-'+key].value;
  for(const key of ['width','depth','height','offset','pitch','overhang'] as const) if((form.elements as unknown as Fields)['cs-'+key]) {const v=(form.elements as unknown as Fields)['cs-'+key].value;s[key]=v===''?NaN:Number(v);}
  if((form.elements as unknown as Fields)['cs-floorTexture']) next.floorTexture=(form.elements as unknown as Fields)['cs-floorTexture'].value;
  if((form.elements as unknown as Fields)['cs-ownFloor']) s.floorTexture=(form.elements as unknown as Fields)['cs-ownFloor'].value;
  for(const key of ['baseHeight','wall','roof','play','textureScale','textureJoint','textureDepth','textureRelief','edgeRound','wear'] as const) {const v=(form.elements as unknown as Fields)['cs-'+key].value;next[key]=v===''?NaN:Number(v);}
  return {...next,sections:b.sections.map((p,i)=>i===index?s:p)};
}
