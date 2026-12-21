import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  LayoutGrid,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { Announcement } from '../types/database';
import { WINNER_MODAL_DURATION_MS } from '../constants/stations';
import { playWinnerFanfare, speakThaiWinner, stopThaiSpeech } from '../lib/audio';

interface WinnerModalProps {
  winner: Announcement | null;
  upcomingQueue: Announcement[];
  roundWinners: Announcement[];
  showSummary: boolean;
  sfxEnabled: boolean;
  ttsEnabled: boolean;
  onNext: () => void;
  onJumpToSummary: () => void;
  onCloseSummary: () => void;
}

const TOTAL_SECONDS = Math.ceil(WINNER_MODAL_DURATION_MS / 1000);

export function WinnerModal({
  winner,
  upcomingQueue,
  roundWinners,
  showSummary,
  sfxEnabled,
  ttsEnabled,
  onNext,
  onJumpToSummary,
  onCloseSummary,
}: WinnerModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);

  // Effects for each spotlight station (20s timer + confetti + fanfare + Thai TTS)
  useEffect(() => {
    if (!winner || showSummary) return;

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

    const countdownInterval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const dismissTimer = window.setTimeout(() => {
      onNext();
    }, WINNER_MODAL_DURATION_MS);

    return () => {
      if (speechTimer) window.clearTimeout(speechTimer);
      window.clearTimeout(secondBurstTimer);
      window.clearInterval(countdownInterval);
      window.clearTimeout(dismissTimer);
    };
  }, [winner, showSummary, sfxEnabled, ttsEnabled, onNext]);

  // Celebratory confetti when Grand Summary appears
  useEffect(() => {
    if (!showSummary || roundWinners.length === 0) return;

    if (sfxEnabled) {
      playWinnerFanfare();
    }

    const palette = ['#E11D48', '#EA580C', '#D97706', '#059669', '#0284C7', '#5b2eff', '#06c755'];
    confetti({
      particleCount: 90,
      spread: 90,
      startVelocity: 50,
      origin: { x: 0.5, y: 0.65 },
      colors: palette,
      zIndex: 100,
    });
  }, [showSummary, roundWinners.length, sfxEnabled]);

  // ============================================================================
  // VIEW 2: GRAND SUMMARY SCREEN (All winners from the round together)
  // ============================================================================
  if (showSummary && roundWinners.length > 0) {
    const sortedSummary = [...roundWinners].sort((a, b) => a.station_id - b.station_id);
    const topSummary = sortedSummary.slice(0, 4);
    const bottomSummary = sortedSummary.slice(4);

    return (
      <div
        className="fixed inset-0 z-50 nb-bg-canvas flex flex-col overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="สรุปรายชื่อผู้โชคดีทั้งหมด"
      >
        {/* Summary Top Header */}
        <header className="bg-white border-b-2 border-[#161616] sticky top-0 z-20">
          <div className="max-w-[1720px] mx-auto px-5 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-[14px] bg-[#5b2eff] border-2 border-[#161616] shadow-[3px_3px_0_#161616] text-white flex items-center justify-center shrink-0">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[#161616]">
                    ประกาศรายชื่อผู้โชคดีทั้งหมด
                  </h2>
                  <span className="nb-pill bg-[#D9F99D] text-[#161616] px-3 py-0.5 text-sm">
                    ครบ {sortedSummary.length} สถานี
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#555555]">
                  ขอแสดงความยินดีกับนักเรียนผู้โชคดีทุกระดับชั้น!
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                stopThaiSpeech();
                onCloseSummary();
              }}
              className="nb-btn nb-btn-primary px-6 py-3 text-base"
            >
              <LayoutGrid className="w-5 h-5" />
              <span>กลับหน้าบอร์ดหลัก (เริ่มรอบถัดไป)</span>
            </button>
          </div>
        </header>

        {/* Summary Cards Grid */}
        <main className="flex-1 max-w-[1720px] w-full mx-auto px-5 sm:px-8 py-8 flex flex-col justify-center gap-7">
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              topSummary.length <= 2
                ? 'lg:grid-cols-2 max-w-4xl mx-auto w-full'
                : topSummary.length === 3
                ? 'lg:grid-cols-3 max-w-6xl mx-auto w-full'
                : 'lg:grid-cols-4'
            } gap-6`}
          >
            {topSummary.map((item) => (
              <div
                key={item.id}
                className="animate-stage-slide-up nb-card p-6 flex flex-col items-center text-center justify-between min-h-[240px]"
                style={{ boxShadow: `6px 6px 0px 0px ${item.color_hex}` }}
              >
                <span
                  className="nb-pill px-4 py-1.5 text-base sm:text-lg text-white"
                  style={{ backgroundColor: item.color_hex }}
                >
                  {item.station_name}
                </span>

                <div className="my-6 flex flex-col items-center gap-2">
                  <Sparkles className="w-6 h-6" style={{ color: item.color_hex }} />
                  <p className="text-2xl sm:text-3xl xl:text-4xl font-extrabold text-[#161616] leading-snug break-words">
                    {item.student_name}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#06c755] bg-[#f7f7f2] px-3 py-1 rounded-full border border-[#161616]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  ประกาศผลแล้ว
                </span>
              </div>
            ))}
          </div>

          {bottomSummary.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:w-[76%] lg:mx-auto">
              {bottomSummary.map((item) => (
                <div
                  key={item.id}
                  className="animate-stage-slide-up nb-card p-6 flex flex-col items-center text-center justify-between min-h-[240px]"
                  style={{ boxShadow: `6px 6px 0px 0px ${item.color_hex}` }}
                >
                  <span
                    className="nb-pill px-4 py-1.5 text-base sm:text-lg text-white"
                    style={{ backgroundColor: item.color_hex }}
                  >
                    {item.station_name}
                  </span>

                  <div className="my-6 flex flex-col items-center gap-2">
                    <Sparkles className="w-6 h-6" style={{ color: item.color_hex }} />
                    <p className="text-2xl sm:text-3xl xl:text-4xl font-extrabold text-[#161616] leading-snug break-words">
                      {item.student_name}
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#06c755] bg-[#f7f7f2] px-3 py-1 rounded-full border border-[#161616]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    ประกาศผลแล้ว
                  </span>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    );
  }

  if (!winner) return null;

  // ============================================================================
  // VIEW 1: SPLIT-SCREEN SPOTLIGHT SHOWCASE (Featured Left + Queue Sidebar Right)
  // ============================================================================
  const totalInRound = roundWinners.length + upcomingQueue.length;
  const currentStepNumber = roundWinners.length;
  const visibleUpcoming = upcomingQueue.slice(0, 4);

  const handleSkipNext = () => {
    stopThaiSpeech();
    onNext();
  };

  const handleJumpSummary = () => {
    stopThaiSpeech();
    onJumpToSummary();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161616]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 lg:p-7"
      role="dialog"
      aria-modal="true"
      aria-label="ประกาศผลผู้โชคดีทีละสถานี"
    >
      <div className="w-full max-w-[1640px] h-[92vh] max-h-[920px] bg-white rounded-[24px] border-[3px] border-[#161616] shadow-[8px_8px_0_#161616] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT COLUMN (8/12): BIG FEATURED STAGE */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col justify-between p-5 sm:p-8 lg:p-10 bg-white lg:border-r-[3px] border-[#161616] overflow-y-auto">
          {/* Top Bar inside Left Stage (matching reference header + square arrows) */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-lg sm:text-xl font-extrabold uppercase tracking-wide text-[#161616]">
                กำลังประกาศผล
              </span>
              <span className="nb-pill bg-[#f7f7f2] text-[#161616] px-3.5 py-1 text-sm">
                สถานีที่ {currentStepNumber} / {totalInRound}
              </span>
              <span className="nb-pill bg-[#FEF08A] text-[#161616] px-3.5 py-1 text-sm">
                <Clock className="w-4 h-4" />
                {upcomingQueue.length > 0
                  ? `สถานีถัดไปใน ${secondsLeft} วิ`
                  : `สรุปรวมใน ${secondsLeft} วิ`}
              </span>
            </div>

            {/* Square Neo-Brutalist Control Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSkipNext}
                className="nb-btn px-4 py-2 text-sm text-white"
                style={{ backgroundColor: winner.color_hex }}
                title={upcomingQueue.length > 0 ? 'ข้ามไปสถานีถัดไป' : 'ไปหน้าสรุปรวมทั้งหมด'}
              >
                <span>
                  {upcomingQueue.length > 0 ? 'สถานีถัดไป' : 'ดูสรุปรวม'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopThaiSpeech();
                  onCloseSummary();
                }}
                className="nb-btn nb-btn-surface p-2"
                title="ปิดหน้าประกาศผล"
                aria-label="ปิดหน้าประกาศผล"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* BIG FEATURED SPOTLIGHT CARD */}
          <div
            key={winner.id}
            className="animate-stage-slide-up flex-1 flex flex-col rounded-[22px] border-[3px] border-[#161616] shadow-[6px_6px_0_#161616] overflow-hidden bg-white"
          >
            {/* Upper Colored Banner Zone (like the pink framed artwork zone in reference) */}
            <div
              className="px-6 py-8 sm:py-10 flex flex-col items-center justify-center text-center border-b-[3px] border-[#161616] relative overflow-hidden"
              style={{ backgroundColor: winner.color_hex }}
            >
              <div className="relative flex items-center justify-center mb-5">
                <span className="animate-ripple-1 absolute w-28 h-28 sm:w-32 sm:h-32 rounded-full border-[4px] border-white/70 pointer-events-none" />
                <span className="animate-ripple-2 absolute w-28 h-28 sm:w-32 sm:h-32 rounded-full border-[4px] border-[#161616]/50 pointer-events-none" />
                <div className="relative z-10 w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-white border-[3px] border-[#161616] shadow-[5px_5px_0_#161616] flex items-center justify-center">
                  <Trophy
                    className="w-14 h-14 sm:w-16 sm:h-16"
                    style={{ color: winner.color_hex }}
                    strokeWidth={2.3}
                  />
                </div>
              </div>

              <div className="inline-flex items-center gap-2 px-7 py-2 rounded-full bg-white border-[3px] border-[#161616] shadow-[4px_4px_0_#161616] text-xl sm:text-2xl lg:text-3xl font-extrabold text-[#161616]">
                <span>{winner.station_name}</span>
              </div>
            </div>

            {/* Lower White Info Zone (like WEATHERLY section in reference) */}
            <div className="flex-1 px-6 sm:px-10 py-8 sm:py-10 flex flex-col items-center justify-center text-center bg-white">
              <p className="text-lg sm:text-2xl font-bold text-[#555555] mb-3">
                ขอแสดงความยินดีกับผู้โชคดี
              </p>
              <h2 className="text-4xl sm:text-6xl xl:text-[78px] font-extrabold text-[#161616] tracking-tight leading-tight break-words max-w-full">
                {winner.student_name}
              </h2>
            </div>

            {/* 20s Progress Bar */}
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

          {/* Pagination Dots at Bottom of Left Stage */}
          <div className="mt-5 flex items-center justify-center gap-2.5">
            {Array.from({ length: totalInRound }).map((_, idx) => {
              const isCurrent = idx === currentStepNumber - 1;
              const isDone = idx < currentStepNumber - 1;
              return (
                <span
                  key={idx}
                  className={`h-3.5 rounded-full border-2 border-[#161616] transition-all duration-300 ${
                    isCurrent
                      ? 'w-9 bg-[#161616]'
                      : isDone
                      ? 'w-3.5 bg-[#06c755]'
                      : 'w-3.5 bg-white'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN (4/12): LIME NEO-BRUTALIST UPCOMING QUEUE SIDEBAR */}
        <aside className="hidden lg:flex lg:col-span-4 xl:col-span-3 flex-col justify-between p-6 bg-[#D9F99D]">
          <div className="flex flex-col gap-4 overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold uppercase tracking-wide text-[#161616]">
                คิวถัดไป ({upcomingQueue.length})
              </h3>
              <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-white border-2 border-[#161616]">
                ทีละ 20 วิ
              </span>
            </div>

            {/* Stacked Upcoming Station Cards (like Cert 1, Cert 2, Cert 3 in reference!) */}
            {visibleUpcoming.length === 0 ? (
              <div className="bg-white rounded-[18px] border-2 border-[#161616] shadow-[4px_4px_0_#161616] p-6 text-center flex flex-col items-center gap-3 my-4">
                <div className="w-12 h-12 rounded-[14px] bg-[#5b2eff] border-2 border-[#161616] text-white flex items-center justify-center">
                  <Sparkles className="w-6 h-6" />
                </div>
                <p className="text-lg font-extrabold text-[#161616]">
                  สถานีสุดท้ายแล้ว!
                </p>
                <p className="text-sm font-semibold text-[#555555]">
                  เมื่อครบเวลาจะแสดงหน้ารวมรายชื่อผู้โชคดีทั้งหมด
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                {visibleUpcoming.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`rounded-[16px] border-2 border-[#161616] shadow-[4px_4px_0_#161616] p-4 flex flex-col gap-2 transition-all ${
                      idx === 0 ? 'bg-white' : 'bg-white/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-3 py-1 rounded-full border-2 border-[#161616] text-xs font-extrabold text-white"
                        style={{ backgroundColor: item.color_hex }}
                      >
                        {item.station_name}
                      </span>
                      <span className="text-xs font-extrabold text-[#555555]">
                        {idx === 0 ? 'คิวถัดไป' : `ลำดับ +${idx + 1}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-base font-extrabold text-[#161616]">
                        รอเฉลยชื่อ...
                      </span>
                      <Clock className="w-4 h-4 text-[#555555]" />
                    </div>
                  </div>
                ))}

                {upcomingQueue.length > visibleUpcoming.length && (
                  <div className="text-center text-sm font-extrabold text-[#161616] py-1">
                    + อีก {upcomingQueue.length - visibleUpcoming.length} สถานี
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Action Button in Sidebar (like VIEW ALL CERTIFICATIONS ->) */}
          <div className="pt-4 mt-4 border-t-2 border-[#161616] flex flex-col gap-2.5">
            <div className="text-xs font-bold text-[#161616] flex items-center justify-between">
              <span>ประกาศไปแล้ว</span>
              <span>{roundWinners.length} สถานี</span>
            </div>
            <button
              type="button"
              onClick={handleJumpSummary}
              className="nb-btn nb-btn-surface w-full py-3 px-4 text-sm justify-between"
            >
              <span>ดูรายชื่อรวมทั้งหมด</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
