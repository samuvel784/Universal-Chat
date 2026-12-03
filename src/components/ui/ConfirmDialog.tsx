import { useRef, useState, type ReactNode } from 'react';
import Modal from './Modal';
import { button } from '../../lib/ui';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/** Confirmation for destructive or irreversible actions. Cancel is focused first so Enter never confirms by accident. */
export default function ConfirmDialog({ open, title, description, confirmLabel, cancelLabel = 'Cancel', tone = 'danger', onConfirm, onCancel }: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
    } catch (err) {
      setError((err as { error?: string; message?: string })?.error || (err as Error)?.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      dismissible={!busy}
      initialFocusRef={cancelRef}
      footer={(
        <>
          <button ref={cancelRef} type="button" className={button('secondary')} onClick={onCancel} disabled={busy}>{cancelLabel}</button>
          <button type="button" className={button(tone === 'danger' ? 'danger' : 'primary')} onClick={run} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </>
      )}
    >
      <div className="text-sm text-gray-700 dark:text-gray-300 space-y-2">{description}</div>
      {error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </Modal>
  );
}
