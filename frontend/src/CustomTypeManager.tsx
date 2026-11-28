import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { api } from './account';
import IconPicker from './IconPicker';
import type { CustomEntityType } from './worlds';

type SchemaRow = { key: string; placeholder: string };
type Draft = {
  name: string; singularName: string; icon: string; color: string; schema: SchemaRow[];
};

const emptyDraft = (): Draft => ({
  name: '', singularName: '', icon: 'Shapes', color: '#eac183', schema: [],
});

export default function CustomTypeManager({ worldId, open, editing, onClose, onSaved }: {
  worldId: string;
  open: boolean;
  editing?: CustomEntityType | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [draft, setDraft] = useState(emptyDraft);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setDraft(editing ? {
      name: editing.name,
      singularName: editing.singularName,
      icon: editing.icon || 'Shapes',
      color: editing.color || '#eac183',
      schema: (editing.attributeSchemaJson ?? []).map(row => ({
        key: row.key, placeholder: row.placeholder ?? '',
      })),
    } : emptyDraft());
    const element = dialog.current!;
    if (!element.open) element.showModal();
    cancelButton.current?.focus();
  }, [open, editing]);

  function close() {
    dialog.current?.close();
    onClose();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    void api(editing ? '/worlds/' + worldId + '/custom-types/' + editing.id : '/worlds/' + worldId + '/custom-types', {
      method: editing ? 'PUT' : 'POST',
      body: JSON.stringify({
        name: draft.name,
        singularName: draft.singularName,
        icon: draft.icon,
        color: draft.color,
        attributeSchemaJson: draft.schema.filter(row => row.key.trim()).map(row => ({
          key: row.key.trim(),
          placeholder: row.placeholder.trim() || undefined,
        })),
      }),
    }).then(() => {
      onSaved();
      close();
    }, err => {
      setError(err instanceof Error ? err.message : 'ذخیرهٔ نوع ناموفق بود.');
    }).finally(() => setSaving(false));
  }

  if (!open) return null;

  return <dialog ref={dialog} className="action-dialog custom-type-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); close(); }}>
    <h2 id={titleId}>{editing ? 'ویرایش نوع سفارشی' : 'نوع موجودیت تازه'}</h2>
    <form className="place-form" onSubmit={submit}>
      <label>نام جمع<input dir="auto" required maxLength={100} value={draft.name}
        onChange={event => setDraft(value => ({ ...value, name: event.target.value }))}/></label>
      <label>نام مفرد<input dir="auto" required maxLength={100} value={draft.singularName}
        onChange={event => setDraft(value => ({ ...value, singularName: event.target.value }))}/></label>
      <IconPicker value={draft.icon} onChange={icon => setDraft(value => ({ ...value, icon }))}/>
      <label>رنگ<input type="color" value={draft.color}
        onChange={event => setDraft(value => ({ ...value, color: event.target.value }))}/></label>
      <fieldset>
        <legend>قالب ویژگی‌های پیش‌فرض</legend>
        {draft.schema.map((row, index) => <div className="attribute-row" key={index}>
          <input dir="auto" placeholder="کلید" maxLength={100} value={row.key}
            onChange={event => setDraft(value => ({
              ...value,
              schema: value.schema.map((item, i) => i === index ? { ...item, key: event.target.value } : item),
            }))}/>
          <input dir="auto" placeholder="راهنما" maxLength={200} value={row.placeholder}
            onChange={event => setDraft(value => ({
              ...value,
              schema: value.schema.map((item, i) => i === index ? { ...item, placeholder: event.target.value } : item),
            }))}/>
          <button type="button" className="icon-button" aria-label="حذف ویژگی"
            onClick={() => setDraft(value => ({ ...value, schema: value.schema.filter((_, i) => i !== index) }))}>
            <Trash2 size={15}/>
          </button>
        </div>)}
        <button type="button" className="secondary-button" disabled={draft.schema.length >= 30}
          onClick={() => setDraft(value => ({ ...value, schema: [...value.schema, { key: '', placeholder: '' }] }))}>
          <Plus size={14}/> ویژگی تازه
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="action-dialog-buttons">
        <button ref={cancelButton} type="button" className="secondary-button" onClick={close}>لغو</button>
        <button type="submit" className="primary-button" disabled={saving}>{saving ? 'در حال ذخیره…' : 'ذخیره'}</button>
      </div>
    </form>
  </dialog>;
}
