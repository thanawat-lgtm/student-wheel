import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Loader2, Sparkles, Trophy, Users } from 'lucide-react';
import type { Announcement, Station } from '../types/database';

interface StationDisplayCardProps {
  station: Station;
  latestWinner: Announcement | null;
  recentWinners: Announcement[];
  remainingCount: number;
  totalCount: number;
  isSpinning: boolean;
  isPendingReveal: boolean;
  isMostRecent: boolean;
  isLockingIn: boolean;
  shufflePool: string[];
}

export function StationDisplayCard({
  station,
  latestWinner,
  recentWinners,
  remainingCount,
  totalCount,
  isSpinning,
  isPendingReveal,
  isMostRecent,
  isLockingIn,
  shufflePool,
}: StationDisplayCardProps) {
  const [shuffleIndex, setShuffleIndex] = useState(0);

  useEffect(() => {
    if (!isSpinning) return;
    const pool = shufflePool.length > 0 ? shufflePool : ['กำลังสุ่มรายชื่อ...'];
    const interval = window.setInterval(() => {
      setShuffleIndex((prev) => (prev + 1) % pool.length);
    }, 75);
    return () => window.clearInterval(interval);
  }, [isSpinning, shufflePool]);

  const currentShuffleName =
    shufflePool.length > 0
      ? shufflePool[shuffleIndex % shufflePool.length]
      : 'กำลังสุ่มรายชื่อ...';

  const previousWinners = recentWinners.slice(1, 3);

  return (
    <div
      className={`relative flex flex-col justify-between bg-white rounded-[22px] border-2 border-[#161616] transition-all duration-120 overflow-hidden ${
        isSpinning ? 'animate-border-pulse' : ''
      } ${isLockingIn ? 'animate-lock-in' : ''}`}
      style={{
        boxShadow: isSpinning
          ? `6px 6px 0px 0px ${station.color_hex}`
          : isPendingReveal
          ? '6px 6px 0px 0px #06c755'
          : isMostRecent
          ? `6px 6px 0px 0px ${station.color_hex}`
          : '6px 6px 0px 0px #161616',
        ['--pulse-solid' as string]: station.color_hex,
      }}
    >
      {/* Card Header */}
      <div
        className="px-5 py-4 flex items-center justify-between gap-2.5 border-b-2 border-[#161616]"
        style={{ backgroundColor: station.light_hex }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="shrink-0 inline-flex items-center justify-center px-3 py-1 rounded-[10px] border-2 border-[#161616] shadow-[2px_2px_0_#161616] text-sm font-extrabold text-white"
            style={{ backgroundColor: station.color_hex }}
          >
            {station.short_name}
          </span>
          <h3 className="font-extrabold text-[#161616] text-lg sm:text-xl truncate">
            {station.name}
          </h3>
        </div>

        <div className="shrink-0 flex items-center gap-1.5">
          {isSpinning ? (
            <span
              className="nb-pill px-3 py-1 text-xs sm:text-sm text-white"
              style={{ backgroundColor: station.color_hex }}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              กำลังสุ่ม
            </span>
          ) : isPendingReveal ? (
            <span className="nb-pill px-3 py-1 text-xs sm:text-sm bg-[#06c755] text-white">
              <CheckCircle2 className="w-3.5 h-3.5" />
              สุ่มแล้ว
            </span>
          ) : isMostRecent && latestWinner ? (
            <span
              className="nb-pill px-3 py-1 text-xs sm:text-sm text-white"
              style={{ backgroundColor: '#5b2eff' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              ล่าสุด
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs sm:text-sm font-bold bg-white text-[#161616] border-2 border-[#161616] shadow-[2px_2px_0_#161616]">
              <Users className="w-3.5 h-3.5" />
              {remainingCount}/{totalCount}
            </span>
          )}
        </div>
      </div>

      {/* Card Body: Live Slot Shuffle OR Pending Reveal OR Latest Winner */}
      <div className="px-5 py-8 flex-1 flex flex-col items-center justify-center text-center min-h-[195px] sm:min-h-[220px]">
        {isSpinning ? (
          <div className="w-full flex flex-col items-center gap-3">
            <span
              className="text-sm font-extrabold uppercase tracking-wider px-3 py-1 rounded-full border-2 border-[#161616] bg-white"
              style={{ color: station.color_hex }}
            >
              วงล้อกำลังหมุน...
            </span>
            <div
              key={shuffleIndex}
              className="animate-slot-flicker w-full px-4 py-3.5 rounded-[16px] border-2 border-[#161616] shadow-[3px_3px_0_#161616] font-extrabold text-2xl sm:text-3xl truncate"
              style={{
                backgroundColor: station.light_hex,
                color: '#161616',
              }}
            >
              {currentShuffleName}
            </div>
          </div>
        ) : isPendingReveal ? (
          <div className="w-full flex flex-col items-center gap-3">
            <div className="w-14 h-14 rounded-[16px] bg-[#06c755] border-2 border-[#161616] shadow-[3px_3px_0_#161616] text-white flex items-center justify-center">
              <Clock className="w-7 h-7" />
            </div>
            <p className="text-xl sm:text-2xl font-extrabold text-[#161616]">
              สุ่มรายชื่อเสร็จแล้ว!
            </p>
            <span className="nb-pill bg-[#FEF08A] text-[#161616] px-3.5 py-1 text-xs sm:text-sm">
              รอครบทุกสถานีเพื่อประกาศผล
            </span>
          </div>
        ) : latestWinner ? (
          <div className="w-full flex flex-col items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#555555]">
              <Trophy className="w-4 h-4" style={{ color: station.color_hex }} />
              <span>ผู้โชคดีล่าสุด</span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[32px] font-extrabold text-[#161616] leading-snug break-words w-full">
              {latestWinner.student_name}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 text-[#555555]">
            <div
              className="w-14 h-14 rounded-[16px] border-2 border-[#161616] shadow-[3px_3px_0_#161616] flex items-center justify-center"
              style={{ backgroundColor: station.light_hex }}
            >
              <Trophy className="w-7 h-7" style={{ color: station.color_hex }} />
            </div>
            <p className="text-base sm:text-lg font-bold">รอการหมุนสุ่ม...</p>
          </div>
        )}
      </div>

      {/* Card Footer */}
      <div className="px-5 py-3 bg-[#f7f7f2] border-t-2 border-[#161616] flex items-center justify-between gap-2 text-xs sm:text-sm text-[#555555] min-h-[46px]">
        {previousWinners.length > 0 ? (
          <div className="truncate font-semibold">
            <span className="font-extrabold text-[#161616] mr-1.5">ก่อนหน้า:</span>
            <span>{previousWinners.map((w) => w.student_name).join(' • ')}</span>
          </div>
        ) : (
          <span className="font-bold">
            คงเหลือ {remainingCount} จาก {totalCount} คน
          </span>
        )}
        <span className="shrink-0 font-extrabold text-[#161616] bg-white px-2.5 py-0.5 rounded-full border border-[#161616]">
          สุ่มแล้ว {Math.max(0, totalCount - remainingCount)}
        </span>
      </div>
    </div>
  );
}
