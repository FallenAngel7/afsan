import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';

type ActionDialogOptions = {
  title: string;
  message: string;
  actionLabel: string;
  cancelLabel?: string | null;
  destructive?: boolean;
};

type RequestAction = (options: ActionDialogOptions) => Promise<boolean>;
const ActionDialogContext = createContext<RequestAction | null>(null);

export function useActionDialog() {
  const request = useContext(ActionDialogContext);
  if (!request) throw new Error('ActionDialogProvider is required.');
  return request;
}

export function ActionDialogProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const actionButton = useRef<HTMLButtonElement>(null);
  const pending = useRef<((approved: boolean) => void) | null>(null);
  const [options, setOptions] = useState<ActionDialogOptions | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  const request = useCallback<RequestAction>(details => {
    if (pending.current) return Promise.resolve(false);
    return new Promise(resolve => {
      pending.current = resolve;
      setOptions(details);
    });
  }, []);

  useEffect(() => {
    if (!options) return;
    const element = dialog.current!;
    if (!element.open) element.showModal();
    (cancelButton.current ?? actionButton.current)?.focus();
  }, [options]);

  useEffect(() => () => {
    pending.current?.(false);
    pending.current = null;
  }, []);

  function settle(approved: boolean) {
    const resolve = pending.current;
    if (!resolve) return;
    pending.current = null;
    dialog.current?.close();
    setOptions(null);
    resolve(approved);
  }

  return <ActionDialogContext.Provider value={request}>
    {children}
    {options && <dialog ref={dialog} className="action-dialog" role="alertdialog"
      aria-labelledby={titleId} aria-describedby={descriptionId}
      onCancel={event => { event.preventDefault(); settle(false); }}>
      <h2 id={titleId}>{options.title}</h2>
      <p id={descriptionId} dir="auto">{options.message}</p>
      <div className="action-dialog-buttons">
        {options.cancelLabel !== null && <button ref={cancelButton} type="button" className="secondary-button"
          onClick={() => settle(false)}>{options.cancelLabel ?? 'لغو'}</button>}
        <button ref={actionButton} type="button" className="primary-button"
          data-destructive={options.destructive || undefined} onClick={() => settle(true)}>{options.actionLabel}</button>
      </div>
    </dialog>}
  </ActionDialogContext.Provider>;
}
