import { useEffect } from "react";
import { FiX } from "react-icons/fi";

/**
 * กล่อง dialog กลางจอที่ทำเอง ใช้แทน confirm()/alert() ของเบราว์เซอร์
 * ปิดได้ด้วยปุ่มกากบาท คลิกฉากหลัง หรือกด Escape
 */
export default function Modal({ open, onClose, title, children, footer, maxWidth = "max-w-lg" }) {
  useEffect(() => {
    if (!open) return;

    const handleEscape = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", handleEscape);

    // กันหน้าหลังเลื่อนตามตอน dialog เปิดอยู่
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-content-primary/40"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidth} max-h-[85vh] flex flex-col bg-white rounded-2xl border border-hugme-border shadow-xl animate-dropdown-pop`}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-hugme-border shrink-0">
          <h2 className="font-bold text-base text-content-primary">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-content-muted hover:text-content-primary transition-colors cursor-pointer p-1 -mr-1"
          >
            <FiX size={18} />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto text-left">{children}</div>

        {footer && (
          <div className="px-5 py-4 border-t border-hugme-border flex justify-end gap-2 shrink-0">{footer}</div>
        )}
      </div>
    </div>
  );
}
