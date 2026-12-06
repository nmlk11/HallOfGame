import { AlertTriangle, Trash2 } from 'lucide-react';

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  error: string | null;
  isDeleting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDeleteModal({
  isOpen,
  title,
  description,
  error,
  isDeleting,
  onConfirm,
  onClose,
}: ConfirmDeleteModalProps) {
  if (!isOpen) return null;

  return (
    <dialog className="modal modal-open" onClose={onClose}>
      <div className="modal-box max-w-md border border-base-300">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-full bg-error/15 text-error shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-lg">{title}</h3>
            <p className="py-2 text-sm opacity-80">{description}</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="alert alert-error text-sm mt-3">
            <span>{error}</span>
          </div>
        )}

        <div className="modal-action">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={isDeleting}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-error gap-2"
            onClick={onConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            Endgültig löschen
          </button>
        </div>
      </div>
      <form method="dialog" className="modal-backdrop">
        <button type="button" onClick={onClose}>
          Schließen
        </button>
      </form>
    </dialog>
  );
}
