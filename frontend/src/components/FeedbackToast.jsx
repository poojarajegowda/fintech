import { useEffect } from "react";

const FeedbackToast = ({ message, type = "success", onDismiss }) => {
  useEffect(() => {
    if (!message) return undefined;
    const timeoutId = window.setTimeout(() => onDismiss?.(), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [message, onDismiss]);

  if (!message) return null;

  const isError = type === "error";

  return (
    <div className="pointer-events-none fixed left-1/2 top-4 z-100 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 px-0">
      <div
        role={isError ? "alert" : "status"}
        className={`pointer-events-auto flex items-start justify-between gap-4 rounded-xl border px-4 py-3 text-sm shadow-lg ${
          isError
            ? "border-rose-200 bg-rose-50 text-rose-700 shadow-rose-900/10"
            : "border-emerald-200 bg-emerald-50 text-emerald-800 shadow-emerald-900/10"
        }`}
      >
        <span>{message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="shrink-0 text-lg leading-4 opacity-60 transition hover:opacity-100"
        >
          ×
        </button>
      </div>
    </div>
  );
};

export default FeedbackToast;
