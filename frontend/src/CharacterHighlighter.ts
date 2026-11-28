import { Extension } from '@tiptap/react';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as ProseNode } from '@tiptap/pm/model';
import { buildMatcher, findMatches, type CharacterMatcher, type MatchableCharacter } from './characterMatcher';

// Read-only character recognition: names written as plain prose get inline decorations.
// The document itself is never changed, so ContentJson stays clean text.

export const characterHighlighterKey = new PluginKey<DecorationSet>('characterHighlighter');

export type CharacterHighlighterOptions = {
  getCharacters: () => MatchableCharacter[];
  onRecognized?: (characterIds: string[]) => void;
};

function decorate(doc: ProseNode, matcher: CharacterMatcher) {
  if (!matcher.size) return { decorations: DecorationSet.empty, ids: [] as string[] };
  const decorations: Decoration[] = [];
  const ids = new Set<string>();
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    // Text runs are split at atoms (e.g. @mention nodes) so a mention is never decorated twice.
    let run = '';
    let runStart = -1;
    const flush = () => {
      if (run) for (const match of findMatches(run, matcher)) {
        ids.add(match.characterId);
        decorations.push(Decoration.inline(runStart + match.from, runStart + match.to,
          { class: 'lore-entity-hit', 'data-character-id': match.characterId }));
      }
      run = '';
      runStart = -1;
    };
    node.forEach((child, offset) => {
      const childPos = pos + 1 + offset;
      if (child.isText && child.text) {
        if (runStart < 0) runStart = childPos;
        run += child.text;
      } else flush();
    });
    flush();
    return false;
  });
  return { decorations: DecorationSet.create(doc, decorations), ids: [...ids].sort() };
}

function sameIds(a: string[], b: string[]) {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

export const CharacterHighlighter = Extension.create<CharacterHighlighterOptions>({
  name: 'characterHighlighter',
  addOptions() { return { getCharacters: () => [] }; },
  addProseMirrorPlugins() {
    const options = this.options;
    let matcher: CharacterMatcher | null = null;
    let source: MatchableCharacter[] | null = null;
    let lastIds: string[] = [];
    const currentMatcher = () => {
      const characters = options.getCharacters();
      if (characters !== source) { source = characters; matcher = buildMatcher(characters); }
      return matcher!;
    };
    const publish = (ids: string[]) => {
      if (sameIds(ids, lastIds)) return;
      lastIds = ids;
      options.onRecognized?.(ids);
    };
    return [new Plugin<DecorationSet>({
      key: characterHighlighterKey,
      state: {
        init: (_config, state: EditorState) => {
          const next = decorate(state.doc, currentMatcher());
          publish(next.ids);
          return next.decorations;
        },
        apply(tr, previous) {
          const fresh = tr.getMeta(characterHighlighterKey) as DecorationSet | undefined;
          if (fresh) return fresh;
          return tr.docChanged ? previous.map(tr.mapping, tr.doc) : previous;
        },
      },
      props: { decorations: state => characterHighlighterKey.getState(state) },
      view(view) {
        let timer: number | undefined;
        const schedule = () => {
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            if (view.isDestroyed) return;
            const next = decorate(view.state.doc, currentMatcher());
            publish(next.ids);
            view.dispatch(view.state.tr.setMeta(characterHighlighterKey, next.decorations).setMeta('addToHistory', false));
          }, 200);
        };
        return {
          update(updated, previousState) {
            if (updated.state.doc !== previousState.doc) schedule();
          },
          destroy() { window.clearTimeout(timer); },
        };
      },
    })];
  },
});

/** Re-run recognition immediately, e.g. after the world's character list changes. */
export function rescanCharacters(view: { state: EditorState; dispatch: (tr: EditorState['tr']) => void; isDestroyed?: boolean },
  characters: MatchableCharacter[], onRecognized?: (characterIds: string[]) => void) {
  if (view.isDestroyed) return;
  const next = decorate(view.state.doc, buildMatcher(characters));
  onRecognized?.(next.ids);
  view.dispatch(view.state.tr.setMeta(characterHighlighterKey, next.decorations).setMeta('addToHistory', false));
}
