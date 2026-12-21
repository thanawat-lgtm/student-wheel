import { AlertTriangle } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

export function SupabaseWarningBanner() {
  if (isSupabaseConfigured) return null;

  return (
    <div className="bg-[#FEF08A] border-b-2 border-[#161616] px-4 py-2.5 text-[#161616] text-sm">
      <div className="max-w-7xl mx-auto flex items-center gap-2.5 font-medium">
        <span className="w-6 h-6 rounded-lg bg-[#161616] text-[#FEF08A] flex items-center justify-center shrink-0">
          <AlertTriangle className="w-3.5 h-3.5" />
        </span>
        <p>
          <strong className="font-bold">ยังไม่ได้ตั้งค่า Supabase:</strong> กรุณาคัดลอกไฟล์{' '}
          <code className="px-1.5 py-0.5 bg-white border border-[#161616] rounded font-mono text-xs">.env.example</code>{' '}
          เป็น <code className="px-1.5 py-0.5 bg-white border border-[#161616] rounded font-mono text-xs">.env</code>{' '}
          และใส่ค่า <code className="px-1.5 py-0.5 bg-white border border-[#161616] rounded font-mono text-xs">VITE_SUPABASE_URL</code> และ{' '}
          <code className="px-1.5 py-0.5 bg-white border border-[#161616] rounded font-mono text-xs">VITE_SUPABASE_ANON_KEY</code>{' '}
          แล้วรีสตาร์ทเซิร์ฟเวอร์
        </p>
      </div>
    </div>
  );
}
