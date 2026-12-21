import { useEffect, useState } from 'react';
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

const TOTAL_SECONDS = Math.ceil(WINNER_MODAL_DURATION_MS / 1000);

export function WinnerModal({
  winner,
  remainingQueueCount,
  sfxEnabled,
  ttsEnabled,
  onDismiss,
}: WinnerModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);

  useEffect(() => {
    if (!winner) return;

    setSecondsLeft(TOTAL_SECONDS);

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

    // Live 1-second countdown ticker
    const countdownInterval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const dismissTimer = window.setTimeout(() => {
      onDismiss();
    }, WINNER_MODAL_DURATION_MS);

    return () => {
      if (speechTimer) window.clearTimeout(speechTimer);
      window.clearTimeout(secondBurstTimer);
      window.clearInterval(countdownInterval);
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
        className="animate-spring-bounce nb-card-modal relative w-[94vw] max-w-[1140px] overflow-hidden"
      >
        <div className="px-8 py-10 sm:px-16 sm:py-14 lg:py-16 flex flex-col items-center text-center bg-white">
          {/* Trophy Icon with Expanding Ripple Waves */}
          <div className="relative flex items-center justify-center mb-9">
            <span
              className="animate-ripple-1 absolute w-32 h-32 sm:w-36 sm:h-36 rounded-full border-[4px] pointer-events-none"
              style={{ borderColor: winner.color_hex }}
            />
            <span
              className="animate-ripple-2 absolute w-32 h-32 sm:w-36 sm:h-36 rounded-full border-[4px] pointer-events-none"
              style={{ borderColor: '#161616' }}
            />
            <div
              className="relative z-10 w-32 h-32 sm:w-36 sm:h-36 rounded-full border-[3.5px] border-[#161616] shadow-[5px_5px_0_#161616] flex items-center justify-center text-white"
              style={{ backgroundColor: winner.color_hex }}
            >
              <Trophy className="w-16 h-16 sm:w-20 sm:h-20" strokeWidth={2.2} />
            </div>
          </div>

          {/* Station Pill */}
          <div
            className="nb-pill px-8 py-2.5 text-xl sm:text-2xl md:text-3xl text-white mb-5"
            style={{ backgroundColor: winner.color_hex }}
          >
            <span>{winner.station_name}</span>
          </div>

          <p className="text-[#555555] text-xl sm:text-2xl md:text-3xl font-bold mb-3">
            ขอแสดงความยินดีกับผู้โชคดี
          </p>

          {/* Huge Student Name */}
          <h2 className="text-4xl sm:text-6xl md:text-7xl lg:text-[84px] font-extrabold text-[#161616] tracking-tight leading-tight break-words max-w-full mb-12">
            {winner.student_name}
          </h2>

          {/* Action Bar */}
          <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t-2 border-[#161616]">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-base sm:text-lg font-bold text-[#555555]">
              <span className="nb-pill bg-[#f7f7f2] text-[#161616] px-4 py-1.5">
                {remainingQueueCount > 0
                  ? `สถานีถัดไปใน ${secondsLeft} วินาที`
                  : `ปิดอัตโนมัติใน ${secondsLeft} วินาที`}
              </span>
              {remainingQueueCount > 0 && (
                <span className="nb-pill bg-[#FEF08A] text-[#161616] px-4 py-1.5">
                  เหลืออีก {remainingQueueCount} สถานี
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleManualClose}
              className="nb-btn px-7 py-3.5 text-base sm:text-lg text-white"
              style={{ backgroundColor: '#5b2eff' }}
            >
              {remainingQueueCount > 0 ? (
                <>
                  <SkipForward className="w-5 h-5" />
                  <span>ข้ามไปสถานีถัดไป</span>
                </>
              ) : (
                <>
                  <X className="w-5 h-5" />
                  <span>ปิดหน้าต่าง</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 20s Countdown Progress Bar */}
        <div className="h-5 w-full bg-[#f7f7f2] border-t-2 border-[#161616] overflow-hidden">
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
