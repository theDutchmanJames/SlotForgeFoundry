import { button, choice, esc, field, fmt, sect } from './ui.ts';
import type { Vec3 } from './types.ts';

interface AssemblyPart {
  id: string;
  name: string;
}
interface MateFace {
  point: Vec3;
}
/** The assembly settings being edited (the form's draft, or the saved operation). */
interface AssemblyValues {
  assemblyTarget?: string;
  target?: string;
  combineMethod?: string;
  method?: string;
  alignment?: string;
  gap?: number;
}
interface AssemblyState {
  assemblyParts: AssemblyPart[];
  assemblyFaces: Map<string | undefined, MateFace>;
  pendingMate: string | null;
  op?: AssemblyValues | null;
  assemblyDraft: AssemblyValues;
}

export const assemblyTab = (tab: string) =>
  tab === 'align-parts' || tab === 'combine-parts';

export function assemblyControls(
  tab: string,
  { assemblyParts, assemblyFaces, pendingMate, op, assemblyDraft }: AssemblyState,
) {
  const parts = assemblyParts;
  const values = assemblyDraft;
  const align = tab === 'align-parts';
  const target = values.assemblyTarget ?? op?.target ?? parts[0]?.id;
  const peers = parts.filter((p) => p.id !== target);
  const method = values.combineMethod ?? op?.method ?? 'join';
  const mode = values.alignment ?? op?.alignment ?? 'stack';
  const select = choice(
    'assemblyTarget',
    align ? 'Moves' : method === 'subtract' ? 'Cut out of' : 'Keeps its name',
    target,
    parts.map((p) => [p.id, p.name]),
  );
  const names = peers.map((p) => esc(p.name)).join(', ');
  if (!align)
    return (
      sect('How', choice('combineMethod', 'How', method, [
        ['join', 'Join'],
        ['subtract', 'Cut out'],
        ['intersect', 'Keep overlap'],
      ]) +
      select +
      '<p class="selection-note">' +
      (method === 'subtract' ? 'Cut with' : 'Other parts') +
      ' · ' +
      names +
      '</p>' +
      '<p class="hint">' +
      ({
        join: 'The chosen parts become one.',
        subtract: 'The others are cut out of this part, and are gone after that.',
        intersect: 'Only what the parts share is left.',
      } as Record<string, string>)[method] +
      '</p>')
    );
  let html =
    select +
    '<p class="selection-note">Against · ' +
    names +
    '</p>' +
    choice('alignment', 'How', mode, [
      ['stack', 'On top'],
      ['centres', 'Same middle'],
      ['faces', 'Face to face'],
    ]);
  if (mode === 'faces') {
    html +=
      '<p class="hint">Click a flat face on each part. The two places you clicked meet.</p>';
    for (const [index, id] of [target, peers[0]?.id].entries()) {
      const face = assemblyFaces.get(id);
      const name = index ? 'reference' : 'moving';
      html +=
        button(
          'pick-' + name + '-face',
          index ? 'Choose the face it goes against' : 'Choose the face that moves',
          'select',
          'secondary full',
        ) +
        '<small class="assembly-pick-note">' +
        (pendingMate === id
          ? 'Now click that face on the model.'
          : face
            ? 'Chosen, at ' + face.point.map(fmt).join(', ') + ' mm'
            : 'Not chosen yet, on ' +
              esc(parts.find((p) => p.id === id)?.name ?? 'the part')) +
        '</small>';
    }
  }
  if (mode !== 'centres')
    html +=
      field('partGap', 'Gap', op?.gap ?? 0, 'mm') +
      '<p class="hint">A minus pushes them into each other.</p>';
  return sect('How', html);
}
