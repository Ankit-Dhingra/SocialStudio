import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';

// One confirm dialog and one toast for the whole studio, in the app's own style (instead of the browser's confirm/alert).
//   const { confirm, toast } = useDialog();
//   if (await confirm({ title: 'Delete this reel?', message: '…', confirmLabel: 'Delete', danger: true })) …
//   toast('Saved.');  toast('Could not save.', { error: true });

const DialogContext = createContext(null);

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const [toastState, setToastState] = useState(null);
  const confirmButton = useRef(null);

  const confirm = useCallback(options => new Promise(resolve => {
    setDialog({ confirmLabel: 'Continue', cancelLabel: 'Cancel', ...options, resolve });
  }), []);
  const toast = useCallback((message, options = {}) => setToastState({ message, error: !!options.error, id: Date.now() }), []);

  const close = answer => {
    dialog?.resolve(answer);
    setDialog(null);
  };
  useEffect(() => {
    if (!dialog) return undefined;
    confirmButton.current?.focus();
    const onKey = event => { if (event.key === 'Escape') close(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!toastState) return undefined;
    const timer = setTimeout(() => setToastState(null), toastState.error ? 6000 : 3500);
    return () => clearTimeout(timer);
  }, [toastState]);

  return (
    <DialogContext.Provider value={{ confirm, toast }}>
      {children}
      {dialog && (
        <div className="app-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close(false); }}>
          <div className="app-dialog" role="alertdialog" aria-modal="true" aria-labelledby="app-dialog-title">
            <h3 id="app-dialog-title">{dialog.title}</h3>
            {dialog.message && <p>{dialog.message}</p>}
            <div className="app-dialog-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => close(false)}>{dialog.cancelLabel}</button>
              <button type="button" ref={confirmButton} className={`btn btn-sm ${dialog.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => close(true)}>{dialog.confirmLabel}</button>
            </div>
          </div>
        </div>
      )}
      {toastState && (
        <div key={toastState.id} className="toast-notification app-toast" role={toastState.error ? 'alert' : 'status'}>
          {toastState.error ? <AlertTriangle size={15} color="#fb7185" aria-hidden="true" /> : <CheckCircle2 size={15} color="#4ade80" aria-hidden="true" />}
          <span>{toastState.message}</span>
        </div>
      )}
    </DialogContext.Provider>
  );
}

/** The studio's confirm dialog and toast. Outside the provider it falls back to the browser's own boxes. */
export function useDialog() {
  return useContext(DialogContext) ?? {
    confirm: async ({ title, message }) => window.confirm([title, message].filter(Boolean).join('\n\n')),
    toast: message => window.alert(message),
  };
}
