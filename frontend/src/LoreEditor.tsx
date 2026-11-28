import { EditorContent, useEditor, useEditorState, type JSONContent } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import Mention from '@tiptap/extension-mention';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Bold, Heading2, Italic, List, ListOrdered, Sparkles } from 'lucide-react';
import { entityTypes, searchEntities, type EntityResult, type EntityType, type OpenEntity } from './connectedLore';
import { worldPath } from './routes';
import { CharacterHighlighter, rescanCharacters } from './CharacterHighlighter';
import type { CharacterLite } from './characters';
import { tierLabels, type CharacterTier } from './characterRosterData';

type MentionCommand = (item: { id: string; type: EntityType; label: string }) => void;
type Menu = { items: EntityResult[]; command: MentionCommand; index: number; query: string; create: boolean };
type QuickCreate = { name: string; command: MentionCommand; top: number; left: number };
export type QuickCharacterInput = { name: string; subtitle?: string; tier: CharacterTier };

const noCharacters: CharacterLite[] = [];
const tierOrder = Object.keys(tierLabels) as CharacterTier[];

export default function LoreEditor({ world, value, onChange, onOpen, onExtractSelection, mentionHref, variant = 'default',
  placeholder, characters = noCharacters, onCharacterOpen, onCharacterHover, onRecognizedCharacters, onCreateCharacter }: {
  world: string; value: JSONContent; onChange?: (value: JSONContent) => void; onOpen?: OpenEntity;
  onExtractSelection?: (text: string) => void;
  mentionHref?: (id: string, type: EntityType) => string | undefined;
  variant?: 'default' | 'document';
  placeholder?: string;
  /** World characters recognized in plain text (read-only decorations; the document is never changed). */
  characters?: CharacterLite[];
  onCharacterOpen?: (id: string) => void;
  onCharacterHover?: (id: string | null, anchor: HTMLElement | null) => void;
  /** Fires when the set of plain-text-recognized character ids changes. */
  onRecognizedCharacters?: (characterIds: string[]) => void;
  /** When set, an `@Name` with no matching character offers a quick-create popover; resolves to the new character. */
  onCreateCharacter?: (input: QuickCharacterInput) => Promise<CharacterLite>;
}) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [quick, setQuick] = useState<QuickCreate | null>(null);
  const currentMenu = useRef<Menu | null>(null);
  const editorRef = useRef<ReturnType<typeof useEditor> | undefined>(undefined);
  const callbacks = useRef({ onChange, onOpen, onCharacterOpen, onCharacterHover, onRecognizedCharacters, onCreateCharacter });
  callbacks.current = { onChange, onOpen, onCharacterOpen, onCharacterHover, onRecognizedCharacters, onCreateCharacter };
  const characterList = useRef(characters);
  characterList.current = characters;
  const publishRecognized = useRef((ids: string[]) => {
    callbacks.current.onRecognizedCharacters?.(ids);
  });
  function updateMenu(next: Menu | null) {
    currentMenu.current = next;
    setMenu(next);
  }
  function choose(menu: Menu, item: EntityResult) {
    menu.command({ id: item.id, type: item.type, label: item.name });
  }
  function menuFrom(props: { items: EntityResult[]; command: MentionCommand; query: string }): Menu {
    const query = props.query.trim();
    const exists = props.items.some(item => item.type === 2 && item.name.trim() === query);
    return { items: props.items, command: props.command, index: 0, query,
      create: Boolean(callbacks.current.onCreateCharacter) && query.length >= 2 && !exists };
  }
  function openQuick(from: Menu) {
    const view = editorRef.current?.view;
    const caret = view ? view.coordsAtPos(view.state.selection.from) : null;
    setQuick({
      name: from.query, command: from.command,
      top: Math.min((caret?.bottom ?? 120) + 8, window.innerHeight - 280),
      left: Math.min(Math.max(8, caret?.left ?? 24), window.innerWidth - 328),
    });
    updateMenu(null);
  }
  const extensions = useMemo(() => [
    StarterKit.configure({ link: false, trailingNode: false, heading: { levels: [2, 3] } }),
    CharacterHighlighter.configure({
      getCharacters: () => characterList.current,
      onRecognized: ids => publishRecognized.current(ids),
    }),
    Mention.extend({
      name: 'entityMention',
      addAttributes() { return { ...this.parent?.(), type: {
        default: 2, parseHTML: element => Number(element.getAttribute('data-entity-type') || 2),
      } }; },
    }).configure({
      renderHTML({ node }) {
        const type = Number(node.attrs.type) as EntityType;
        const id = String(node.attrs.id);
        const tab = entityTypes[type]?.tab;
        return ['a', {
          class: 'entity-mention', 'data-type': 'entityMention', 'data-entity-type': type, 'data-id': id, 'data-label': node.attrs.label,
          href: mentionHref ? mentionHref(id, type) : tab ? worldPath(world, tab, id) : undefined,
        }, '@' + (node.attrs.label ?? '')];
      },
      suggestion: {
        char: '@',
        allowedPrefixes: [' ', '\u00a0'],
        debounce: 160,
        items: async ({ query, signal }) => {
          try { return await searchEntities(world, query, signal, 'Place,Character,Group,CustomEntity'); }
          catch { return []; }
        },
        render: () => ({
          onStart: props => updateMenu(menuFrom(props)),
          onUpdate: props => updateMenu(menuFrom(props)),
          onExit: () => updateMenu(null),
          onKeyDown: ({ event }) => {
            const active = currentMenu.current;
            const total = active ? active.items.length + (active.create ? 1 : 0) : 0;
            if (!active || !total) return false;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              const offset = event.key === 'ArrowDown' ? 1 : -1;
              updateMenu({ ...active, index: (active.index + offset + total) % total });
              return true;
            }
            if (event.key !== 'Enter') return false;
            if (active.index >= active.items.length) openQuick(active);
            else choose(active, active.items[active.index]);
            return true;
          },
        }),
      },
    }),
  ], [world, mentionHref]);
  const docPlaceholder = placeholder ?? 'نوشتن این فصل را از اینجا شروع کنید... یا با @ به دفتر جهان ارجاع دهید';
  const editor = useEditor({
    extensions, content: value, editable: Boolean(onChange),
    editorProps: {
      attributes: {
        dir: 'rtl',
        ...(onChange ? {
          role: 'textbox',
          'aria-label': variant === 'document' ? 'متن فصل' : 'یادداشت‌ها',
          'aria-multiline': 'true',
          ...(variant === 'document' ? { 'data-placeholder': docPlaceholder } : {}),
        } : {}),
      },
      handleClick(_view, _pos, event) {
        if (!(event.target instanceof Element) || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false;
        const hit = event.target.closest<HTMLElement>('.lore-entity-hit');
        if (hit?.dataset.characterId && callbacks.current.onCharacterOpen) {
          // Caret placement still happens; opening the codex never interrupts writing.
          callbacks.current.onCharacterOpen(hit.dataset.characterId);
          return false;
        }
        const anchor = event.target.closest<HTMLAnchorElement>('.entity-mention');
        if (!anchor?.dataset.id || !callbacks.current.onOpen) return false;
        event.preventDefault();
        callbacks.current.onOpen({ id: anchor.dataset.id, type: Number(anchor.dataset.entityType) as EntityType });
        return true;
      },
    },
    onCreate: ({ editor }) => {
      editor.view.dom.classList.toggle('is-doc-empty', editor.isEmpty);
    },
    onUpdate: ({ editor }) => {
      editor.view.dom.classList.toggle('is-doc-empty', editor.isEmpty);
      callbacks.current.onChange?.(editor.getJSON());
    },
  }, [extensions, variant, docPlaceholder]);
  editorRef.current = editor;
  useEffect(() => {
    if (editor && !editor.isDestroyed) {
      rescanCharacters(editor.view, characters, ids => publishRecognized.current(ids));
    }
  }, [editor, characters]);
  useEffect(() => {
    const dom = editor && !editor.isDestroyed ? editor.view.dom : null;
    if (!dom) return;
    let current: HTMLElement | null = null;
    const over = (event: MouseEvent) => {
      const hit = event.target instanceof Element ? event.target.closest<HTMLElement>('.lore-entity-hit') : null;
      if (hit === current) return;
      current = hit;
      callbacks.current.onCharacterHover?.(hit?.dataset.characterId ?? null, hit);
    };
    const leave = () => {
      if (!current) return;
      current = null;
      callbacks.current.onCharacterHover?.(null, null);
    };
    dom.addEventListener('mouseover', over);
    dom.addEventListener('mouseleave', leave);
    return () => { dom.removeEventListener('mouseover', over); dom.removeEventListener('mouseleave', leave); };
  }, [editor]);
  const pressed = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor?.isActive('bold'), italic: editor?.isActive('italic'),
    heading: editor?.isActive('heading', { level: 2 }), bullets: editor?.isActive('bulletList'), numbers: editor?.isActive('orderedList'),
  }) });
  const shell = onChange
    ? ('connected-editor' + (variant === 'document' ? ' story-doc-editor' : ''))
    : 'connected-reader';
  return <div className={shell}>
    {onChange && editor && <div className={'connected-toolbar' + (variant === 'document' ? ' story-doc-toolbar' : '')}
      role="group" aria-label="قالب‌بندی متن">
      <button type="button" className="icon-button" aria-label="عنوان" aria-pressed={pressed?.heading} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 size={16}/></button>
      <button type="button" className="icon-button" aria-label="پررنگ" aria-pressed={pressed?.bold} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={16}/></button>
      <button type="button" className="icon-button" aria-label="مورب" aria-pressed={pressed?.italic} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={16}/></button>
      <button type="button" className="icon-button" aria-label="فهرست نشانه‌دار" aria-pressed={pressed?.bullets} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={16}/></button>
      <button type="button" className="icon-button" aria-label="فهرست شماره‌دار" aria-pressed={pressed?.numbers} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={16}/></button>
    </div>}
    {editor && onChange && onExtractSelection && <BubbleMenu editor={editor} pluginKey="chapterLoreExtraction"
      className="ai-lore-selection" options={{ placement: 'top', offset: 8 }}
      shouldShow={({ editor, state }) => editor.isEditable && !menu && !state.selection.empty && Boolean(selectionText(editor).trim())}>
      <button type="button" className="secondary-button" onMouseDown={event => event.preventDefault()}
        onClick={() => onExtractSelection(selectionText(editor))}><Sparkles size={15}/> استخراج به دفتر جهان</button>
    </BubbleMenu>}
    <EditorContent editor={editor}/>
    {onChange && menu && <div className="mention-menu" role="listbox" aria-label="نتایج ارجاع">
      {!menu.items.length && !menu.create && <p>موردی پیدا نشد.</p>}
      {menu.items.map((item, index) => <button type="button" role="option" aria-selected={index === menu.index}
        key={item.type + ':' + item.id} onMouseDown={event => event.preventDefault()} onClick={() => choose(menu, item)}>
        <bdi>{item.name}</bdi><small>{entityTypes[item.type].label}</small>
      </button>)}
      {menu.create && <button type="button" role="option" className="mention-menu-create"
        aria-selected={menu.index === menu.items.length}
        onMouseDown={event => event.preventDefault()} onClick={() => openQuick(menu)}>
        ساخت سریع شخصیت <bdi>«{menu.query}»</bdi>
      </button>}
    </div>}
    {onChange && quick && callbacks.current.onCreateCharacter && <QuickCharacterForm quick={quick}
      create={callbacks.current.onCreateCharacter}
      onDone={created => {
        quick.command({ id: created.id, type: 2, label: created.name });
        setQuick(null);
      }}
      onCancel={() => { setQuick(null); editor?.commands.focus(); }}/>}
  </div>;
}

/** Small popover that creates a character (name, role/subtitle, tier) and hands it back to be mentioned. */
function QuickCharacterForm({ quick, create, onDone, onCancel }: {
  quick: QuickCreate; create: (input: QuickCharacterInput) => Promise<CharacterLite>;
  onDone: (created: CharacterLite) => void; onCancel: () => void;
}) {
  const [name, setName] = useState(quick.name);
  const [subtitle, setSubtitle] = useState('');
  const [tier, setTier] = useState<CharacterTier>('Supporting');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  useEffect(() => { nameInput.current?.focus(); nameInput.current?.select(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true); setError(null);
    try { onDone(await create({ name, subtitle, tier })); }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : 'شخصیت ساخته نشد.');
      setBusy(false);
    }
  }

  return <form className="quick-character" role="dialog" aria-modal="false" aria-label="ساخت سریع شخصیت"
    style={{ top: quick.top, left: quick.left }} onSubmit={event => void submit(event)}
    onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onCancel(); } }}>
    <strong>ساخت سریع شخصیت</strong>
    <label>نام
      <input ref={nameInput} value={name} maxLength={160} onChange={event => setName(event.target.value)} required/>
    </label>
    <label>نقش در داستان
      <input value={subtitle} maxLength={500} onChange={event => setSubtitle(event.target.value)} placeholder="مثلاً: ناخدای کشتی"/>
    </label>
    <label>سطح
      <select value={tier} onChange={event => setTier(event.target.value as CharacterTier)}>
        {tierOrder.map(item => <option key={item} value={item}>{tierLabels[item]}</option>)}
      </select>
    </label>
    {error && <p className="quick-character-error" role="alert">{error}</p>}
    <div className="quick-character-actions">
      <button type="submit" className="primary-button" disabled={busy || !name.trim()}>{busy ? 'در حال ساخت…' : 'ساخت و ارجاع'}</button>
      <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>انصراف</button>
    </div>
  </form>;
}

function selectionText(editor: NonNullable<ReturnType<typeof useEditor>>) {
  const { from, to } = editor.state.selection;
  return editor.state.doc.textBetween(from, to, '\n', node =>
    node.type.name === 'entityMention' ? '@' + (node.attrs.label ?? '') : node.type.name === 'hardBreak' ? '\n' : '');
}
