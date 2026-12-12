// A simple dialog: title, body, and the parent's buttons. Escape or the backdrop closes it (unless busy).
import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function Modal({ title, onClose, busy, children, footer }) {
  useEffect(() => {
    const onKey = event => event.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);
  return (
    <div className="ad-modal-back" onMouseDown={event => event.target === event.currentTarget && !busy && onClose()}>
      <div className="ad-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ad-modal-head"><h3>{title}</h3><button className="ad-icon-btn" onClick={onClose} disabled={busy} aria-label="Close"><X size={16} /></button></div>
        <div className="ad-modal-body">{children}</div>
        {footer && <div className="ad-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }) {
  return <label className="ad-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
