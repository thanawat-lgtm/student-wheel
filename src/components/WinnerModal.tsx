import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, SkipForward, X } from 'lucide-react';
import type { Announcement } from '../types/database';
import { WINNER_MODAL_DURATION_MS } from '../constants/stations';
import { playWinnerFanfare, speakThaiWinner, stopThaiSpeech } from '../lib/audio';

interface WinnerModalProps {
  winner: Announcement | null;
  remainingQueueCount: number;
  sfxEnabled: boolean;
  ttsEnabled: boolean;
  onDismiss: () => void;
}

export function WinnerModal({
  winner,
  remainingQueueCount,
  sfxEnabled,
  ttsEnabled,
  onDismiss,
}: WinnerModalProps) {
  useEffect(() => {
    if (!winner) return;

    if (sfxEnabled) {
      playWinnerFanfare();
    }

    let speechTimer: number | undefined;
    if (ttsEnabled) {
      speechTimer = window.setTimeout(() => {
        speakThaiWinner(winner.student_name, winner.station_name);
      }, 320);
    }

    const palette = [winner.color_hex, '#5b2eff', '#06c755', '#FACC15', '#FB7185', '#161616'];

    const fireSideCannons = () => {
      confetti({
        particleCount: 55,
        angle: 60,
        spread: 62,
        startVelocity: 52,
        origin: { x: 0.02, y: 0.78 },
        colors: palette,
        zIndex: 100,
      });
      confetti({
        particleCount: 55,
        angle: 120,
        spread: 62,
        startVelocity: 52,
        origin: { x: 0.98, y: 0.78 },
        colors: palette,
        zIndex: 100,
      });
    };

    fireSideCannons();
    const secondBurstTimer = window.setTimeout(() => {
      confetti({
        particleCount: 35,
        angle: 65,
        spread: 50,
        startVelocity: 44,
        origin: { x: 0.05, y: 0.65 },
        colors: palette,
        zIndex: 100,
      });
      confetti({
        particleCount: 35,
        angle: 115,
        spread: 50,
        startVelocity: 44,
        origin: { x: 0.95, y: 0.65 },
        colors: palette,
        zIndex: 100,
      });
    }, 450);

    const dismissTimer = window.setTimeout(() => {
      onDismiss();
    }, WINNER_MODAL_DURATION_MS);

    return () => {
      if (speechTimer) window.clearTimeout(speechTimer);
      window.clearTimeout(secondBurstTimer);
      window.clearTimeout(dismissTimer);
    };
  }, [winner, sfxEnabled, ttsEnabled, onDismiss]);

  if (!winner) return null;

  const handleManualClose = () => {
    stopThaiSpeech();
    onDismiss();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#161616]/65 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="ประกาศผลผู้โชคดี"
    >
      <div
        key={winner.id}
        className="animate-spring-bounce nb-card-modal relative w-full max-w-2xl overflow-hidden"
      >
        <div className="px-6 py-8 sm:px-10 sm:py-10 flex flex-col items-center text-center bg-white">
          {/* Trophy Icon with Expanding Ripple Waves */}
          <div className="relative flex items-center justify-center mb-7">
            <span
              className="animate-ripple-1 absolute w-24 h-24 rounded-full border-[3px] pointer-events-none"
              style={{ borderColor: winner.color_hex }}
            />
            <span
              className="animate-ripple-2 absolute w-24 h-24 rounded-full border-[3px] pointer-events-none"
              style={{ borderColor: '#161616' }}
            />
            <div
              className="relative z-10 w-24 h-24 rounded-full border-[3px] border-[#161616] shadow-[4px_4px_0_#161616] flex items-center justify-center text-white"
              style={{ backgroundColor: winner.color_hex }}
            >
              <Trophy className="w-12 h-12" strokeWidth={2.2} />
            </div>
          </div>

          {/* Station Pill */}
          <div
            className="nb-pill px-5 py-1.5 text-base sm:text-lg text-white mb-4"
            style={{ backgroundColor: winner.color_hex }}
          >
            <span>{winner.station_name}</span>
          </div>

          <p className="text-[#555555] text-base sm:text-lg font-bold mb-2">
            ขอแสดงความยินดีกับผู้โชคดี
          </p>

          {/* Huge Student Name */}
          <h2 className="text-3xl sm:text-5xl md:text-6xl font-extrabold text-[#161616] tracking-tight leading-tight break-words max-w-full mb-8">
            {winner.student_name}
          </h2>

          {/* Action Bar */}
          <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-3 pt-5 border-t-2 border-[#161616]">
            <div className="text-sm font-bold text-[#555555]">
              {remainingQueueCount > 0 ? (
                <span className="nb-pill bg-[#FEF08A] text-[#161616] px-3.5 py-1">
                  มีคิวรอประกาศต่ออีก {remainingQueueCount} คน
                </span>
              ) : (
                <span>ปิดอัตโนมัติใน 4.5 วินาที</span>
              )}
            </div>

            <button
              type="button"
              onClick={handleManualClose}
              className="nb-btn px-5 py-2.5 text-sm sm:text-base text-white"
              style={{ backgroundColor: '#5b2eff' }}
            >
              {remainingQueueCount > 0 ? (
                <>
                  <SkipForward className="w-4 h-4" />
                  <span>ข้ามไปคิวถัดไป</span>
                </>
              ) : (
                <>
                  <X className="w-4 h-4" />
                  <span>ปิดหน้าต่าง</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 4.5s Countdown Progress Bar */}
        <div className="h-3.5 w-full bg-[#f7f7f2] border-t-2 border-[#161616] overflow-hidden">
          <div
            key={`bar-${winner.id}`}
            className="h-full w-full origin-left"
            style={{
              backgroundColor: winner.color_hex,
              animation: `progress-shrink ${WINNER_MODAL_DURATION_MS}ms linear forwards`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
