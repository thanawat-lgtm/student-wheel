import { useEffect, useState } from 'react';
import { Loader2, Sparkles, Trophy, Users } from 'lucide-react';
import type { Announcement, Station } from '../types/database';

interface StationDisplayCardProps {
  station: Station;
  latestWinner: Announcement | null;
  recentWinners: Announcement[];
  remainingCount: number;
  totalCount: number;
  isSpinning: boolean;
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
      className={`relative flex flex-col justify-between bg-white rounded-[20px] border-2 border-[#161616] transition-all duration-120 overflow-hidden ${
        isSpinning ? 'animate-border-pulse' : ''
      } ${isLockingIn ? 'animate-lock-in' : ''}`}
      style={{
        boxShadow: isSpinning
          ? `6px 6px 0px 0px ${station.color_hex}`
          : isMostRecent
          ? `5px 5px 0px 0px ${station.color_hex}`
          : '5px 5px 0px 0px #161616',
        ['--pulse-solid' as string]: station.color_hex,
      }}
    >
      {/* Card Header */}
      <div
        className="px-4 py-3 flex items-center justify-between gap-2 border-b-2 border-[#161616]"
        style={{ backgroundColor: station.light_hex }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="shrink-0 inline-flex items-center justify-center px-2.5 py-0.5 rounded-[10px] border-2 border-[#161616] shadow-[2px_2px_0_#161616] text-xs font-extrabold text-white"
            style={{ backgroundColor: station.color_hex }}
          >
            {station.short_name}
          </span>
          <h3 className="font-bold text-[#161616] text-base truncate">
            {station.name}
          </h3>
        </div>

        <div className="shrink-0 flex items-center gap-1.5">
          {isSpinning ? (
            <span
              className="nb-pill px-2.5 py-0.5 text-xs text-white"
              style={{ backgroundColor: station.color_hex }}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              กำลังสุ่ม
            </span>
          ) : isMostRecent && latestWinner ? (
            <span
              className="nb-pill px-2.5 py-0.5 text-xs text-white"
              style={{ backgroundColor: '#5b2eff' }}
            >
              <Sparkles className="w-3 h-3" />
              ล่าสุด
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-white text-[#161616] border-2 border-[#161616] shadow-[2px_2px_0_#161616]">
              <Users className="w-3 h-3" />
              {remainingCount}/{totalCount}
            </span>
          )}
        </div>
      </div>

      {/* Card Body: Live Slot Shuffle OR Latest Winner */}
      <div className="px-4 py-6 flex-1 flex flex-col items-center justify-center text-center min-h-[138px]">
        {isSpinning ? (
          <div className="w-full flex flex-col items-center gap-2.5">
            <span
              className="text-xs font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border-2 border-[#161616] bg-white"
              style={{ color: station.color_hex }}
            >
              วงล้อกำลังหมุน...
            </span>
            <div
              key={shuffleIndex}
              className="animate-slot-flicker w-full px-3.5 py-2.5 rounded-[14px] border-2 border-[#161616] shadow-[3px_3px_0_#161616] font-extrabold text-xl sm:text-2xl truncate"
              style={{
                backgroundColor: station.light_hex,
                color: '#161616',
              }}
            >
              {currentShuffleName}
            </div>
          </div>
        ) : latestWinner ? (
          <div className="w-full flex flex-col items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#555555]">
              <Trophy className="w-3.5 h-3.5" style={{ color: station.color_hex }} />
              <span>ผู้โชคดีล่าสุด</span>
            </div>
            <p className="text-xl sm:text-2xl font-extrabold text-[#161616] leading-snug break-words w-full">
              {latestWinner.student_name}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 text-[#555555]">
            <div
              className="w-11 h-11 rounded-[14px] border-2 border-[#161616] shadow-[2px_2px_0_#161616] flex items-center justify-center"
              style={{ backgroundColor: station.light_hex }}
            >
              <Trophy className="w-5 h-5" style={{ color: station.color_hex }} />
            </div>
            <p className="text-sm font-semibold">รอการหมุนสุ่ม...</p>
          </div>
        )}
      </div>

      {/* Card Footer */}
      <div className="px-4 py-2.5 bg-[#f7f7f2] border-t-2 border-[#161616] flex items-center justify-between gap-2 text-xs text-[#555555] min-h-[40px]">
        {previousWinners.length > 0 ? (
          <div className="truncate font-medium">
            <span className="font-bold text-[#161616] mr-1.5">ก่อนหน้า:</span>
            <span>{previousWinners.map((w) => w.student_name).join(' • ')}</span>
          </div>
        ) : (
          <span className="font-semibold">
            คงเหลือ {remainingCount} จาก {totalCount} คน
          </span>
        )}
        <span className="shrink-0 font-bold text-[#161616] bg-white px-2 py-0.5 rounded-full border border-[#161616]">
          สุ่มแล้ว {Math.max(0, totalCount - remainingCount)}
        </span>
      </div>
    </div>
  );
}
