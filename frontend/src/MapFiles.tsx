import { FolderOpen } from 'lucide-react';
import { useRef, useState } from 'react';
import { useAccount } from './account';
import { useActionDialog } from './ActionDialog';
import { usableDraft } from './draft';
import { useEditor } from './store';
import { parseTemplate } from './template';

export default function MapFiles() {
  const dialog = useRef<HTMLDialogElement>(null);
  const ask = useActionDialog();
  const [message, setMessage] = useState('');

  function download() {
    const scene = useEditor.getState().document;
    const file = new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = (scene.title.replace(/[<>:"/\\|?*]/g, '-').slice(0, 100) || 'afsan') + '.afsan.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function open(file: File) {
    try {
      const scene = parseTemplate(JSON.parse(await file.text()));
      if (!usableDraft(scene)) throw new Error('Invalid map');
      const editor = useEditor.getState();
      if (!dialog.current?.open || !await ask({
        title: 'باز کردن فایل نقشه',
        message: 'نقشهٔ داخل فایل جای نقشهٔ جاری را در ویرایشگر می‌گیرد. ویرایش‌های ذخیره‌نشده کنار گذاشته می‌شوند.',
        actionLabel: 'باز کردن و جایگزینی',
      })) return;
      editor.loadTemplate(scene);
      editor.setZoom(1);
      useAccount.setState({ mapId: null, version: null, savedJson: '' });
      dialog.current?.close();
    } catch {
      setMessage('این فایل نقشهٔ معتبر افسان نیست.');
    }
  }

  return <>
    <button className="icon-button" aria-label="فایل نقشه" title="فایل نقشه" aria-haspopup="dialog"
      onClick={() => { setMessage(''); dialog.current?.showModal(); }}><FolderOpen size={17}/></button>
    <dialog ref={dialog} aria-labelledby="map-files-title">
      <h2 id="map-files-title">فایل نقشه</h2>
      <button className="primary-button" onClick={download}>دانلود نقشهٔ قابل ویرایش</button>
      <label>باز کردن فایل نقشه<input type="file" accept=".json,application/json" onChange={event => {
        const input = event.currentTarget;
        const file = input.files?.[0];
        input.value = '';
        if (file) { setMessage(''); void open(file); }
      }}/></label>
      <p role="status">{message}</p>
      <button className="secondary-button" onClick={() => dialog.current?.close()}>بستن</button>
    </dialog>
  </>;
}
