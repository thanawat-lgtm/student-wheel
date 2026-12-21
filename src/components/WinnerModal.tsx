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
        className="animate-spring-bounce nb-card-modal relative w-full max-w-3xl overflow-hidden"
      >
        <div className="px-6 py-9 sm:px-12 sm:py-12 flex flex-col items-center text-center bg-white">
          {/* Trophy Icon with Expanding Ripple Waves */}
          <div className="relative flex items-center justify-center mb-8">
            <span
              className="animate-ripple-1 absolute w-28 h-28 rounded-full border-[3px] pointer-events-none"
              style={{ borderColor: winner.color_hex }}
            />
            <span
              className="animate-ripple-2 absolute w-28 h-28 rounded-full border-[3px] pointer-events-none"
              style={{ borderColor: '#161616' }}
            />
            <div
              className="relative z-10 w-28 h-28 rounded-full border-[3px] border-[#161616] shadow-[4px_4px_0_#161616] flex items-center justify-center text-white"
              style={{ backgroundColor: winner.color_hex }}
            >
              <Trophy className="w-14 h-14" strokeWidth={2.2} />
            </div>
          </div>

          {/* Station Pill */}
          <div
            className="nb-pill px-6 py-2 text-lg sm:text-xl text-white mb-4"
            style={{ backgroundColor: winner.color_hex }}
          >
            <span>{winner.station_name}</span>
          </div>

          <p className="text-[#555555] text-lg sm:text-xl font-bold mb-2">
            ขอแสดงความยินดีกับผู้โชคดี
          </p>

          {/* Huge Student Name */}
          <h2 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-[#161616] tracking-tight leading-tight break-words max-w-full mb-9">
            {winner.student_name}
          </h2>

          {/* Action Bar */}
          <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-3 pt-5 border-t-2 border-[#161616]">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-sm font-bold text-[#555555]">
              <span className="nb-pill bg-[#f7f7f2] text-[#161616] px-3.5 py-1">
                {remainingQueueCount > 0
                  ? `สถานีถัดไปใน ${secondsLeft} วินาที`
                  : `ปิดอัตโนมัติใน ${secondsLeft} วินาที`}
              </span>
              {remainingQueueCount > 0 && (
                <span className="nb-pill bg-[#FEF08A] text-[#161616] px-3.5 py-1">
                  เหลืออีก {remainingQueueCount} สถานี
                </span>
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
                  <span>ข้ามไปสถานีถัดไป</span>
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

        {/* 20s Countdown Progress Bar */}
        <div className="h-4 w-full bg-[#f7f7f2] border-t-2 border-[#161616] overflow-hidden">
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
