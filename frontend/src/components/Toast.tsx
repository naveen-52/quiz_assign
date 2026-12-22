export function Toast({
  toast,
  onClose,
}: {
  toast: { type: 'success' | 'error'; text: string } | null;
  onClose: () => void;
}) {
  if (!toast) return null;
  return (
    <div
      className={`fixed right-4 bottom-4 z-50 flex items-center gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg ${
        toast.type === 'success'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
          : 'border-red-200 bg-red-50 text-red-800'
      }`}
    >
      <span>{toast.text}</span>
      <button onClick={onClose} className="font-bold opacity-70 hover:opacity-100">
        ×
      </button>
    </div>
  );
}
