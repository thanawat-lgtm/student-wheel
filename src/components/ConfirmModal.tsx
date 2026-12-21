import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  danger = true,
  loading = false,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#161616]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="nb-card-modal w-full max-w-md overflow-hidden">
        <div className="px-6 pt-6 pb-5 flex items-start gap-4">
          <div
            className="w-12 h-12 rounded-[14px] border-2 border-[#161616] shadow-[2px_2px_0_#161616] flex items-center justify-center shrink-0 text-white"
            style={{ backgroundColor: danger ? '#E11D48' : '#5b2eff' }}
          >
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-bold text-[#161616] mb-1">{title}</h3>
            <p className="text-sm text-[#555555] leading-relaxed">{description}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="w-8 h-8 rounded-[10px] border-2 border-[#161616] bg-white hover:bg-[#f0f0ea] flex items-center justify-center text-[#161616] cursor-pointer shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-4 bg-[#f7f7f2] border-t-2 border-[#161616] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="nb-btn nb-btn-surface px-4 py-2 text-sm"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="nb-btn px-4 py-2 text-sm text-white"
            style={{ backgroundColor: danger ? '#E11D48' : '#5b2eff' }}
          >
            {loading ? 'กำลังดำเนินการ...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
