import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { Student } from '../types/database';
import { WHEEL_SPIN_DURATION_MS } from '../constants/stations';
import { playTickSound } from '../lib/audio';

export interface SlotRollerHandle {
  spinToWinner: (winnerIndex: number) => Promise<void>;
}

interface VerticalSlotRollerProps {
  students: Student[];
  stationName: string;
  primaryColor: string;
  lightColor: string;
  tickSoundEnabled: boolean;
}

const ITEM_HEIGHT = 84; // px per row
const VISIBLE_ROWS = 5;
const VIEWPORT_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS; // 420px
const CENTER_ROW_OFFSET = 2; // 0, 1, [2], 3, 4

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export const VerticalSlotRoller = forwardRef<SlotRollerHandle, VerticalSlotRollerProps>(
  function VerticalSlotRoller(
    { students, stationName, primaryColor, lightColor, tickSoundEnabled },
    ref
  ) {
    const stripRef = useRef<HTMLDivElement | null>(null);
    const animFrameRef = useRef<number | null>(null);
    const tickEnabledRef = useRef<boolean>(tickSoundEnabled);

    const [isRolling, setIsRolling] = useState(false);
    const [lockedWinnerId, setLockedWinnerId] = useState<number | null>(null);
    const [reelItems, setReelItems] = useState<Student[]>([]);
    const lastVisibleSliceRef = useRef<Student[]>([]);

    useEffect(() => {
      tickEnabledRef.current = tickSoundEnabled;
    }, [tickSoundEnabled]);

    // Build initial preview reel when idle
    const idleReel = useMemo(() => {
      if (students.length === 0) return [];
      const items: Student[] = [];
      for (let i = 0; i < VISIBLE_ROWS; i++) {
        items.push(students[i % students.length]);
      }
      return items;
    }, [students]);

    // Only populate initial preview reel before any winner is locked (or when list becomes empty)
    useEffect(() => {
      if (isRolling) return;
      if (students.length === 0 && lockedWinnerId === null) {
        setReelItems([]);
        lastVisibleSliceRef.current = [];
        if (stripRef.current) {
          stripRef.current.style.transform = 'translate3d(0, 0px, 0)';
        }
        return;
      }
      if (lockedWinnerId !== null) return;

      setReelItems(idleReel);
      lastVisibleSliceRef.current = idleReel;
      if (stripRef.current) {
        stripRef.current.style.transform = 'translate3d(0, 0px, 0)';
      }
    }, [idleReel, isRolling, lockedWinnerId, students.length]);

    useEffect(() => {
      return () => {
        if (animFrameRef.current !== null) {
          cancelAnimationFrame(animFrameRef.current);
        }
      };
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        spinToWinner: (winnerIndex: number) =>
          new Promise<void>((resolve) => {
            const count = students.length;
            if (count === 0) {
              resolve();
              return;
            }

            const winner = students[winnerIndex];
            const totalSteps = 44; // ~44 names scrolling past in 3.8s for crisp readability
            const newReel: Student[] = [];

            // Keep first 5 currently visible items so the next roll starts smoothly without jumping
            const startSlice =
              lastVisibleSliceRef.current.length === VISIBLE_ROWS
                ? lastVisibleSliceRef.current
                : Array.from({ length: VISIBLE_ROWS }, (_, i) => students[i % count]);

            for (let i = 0; i < VISIBLE_ROWS; i++) {
              newReel.push(startSlice[i]);
            }

            // Fill middle items randomly (avoiding back-to-back duplicates when count > 1)
            for (let i = VISIBLE_ROWS; i < totalSteps; i++) {
              let pick = students[Math.floor(Math.random() * count)];
              if (count > 1 && pick.id === newReel[i - 1]?.id) {
                pick = students[(students.indexOf(pick) + 1) % count];
              }
              newReel.push(pick);
            }

            // Place the exact winner at targetIndex = totalSteps
            const targetIndex = totalSteps;
            newReel.push(winner);

            // Add trailing items below winner so bottom 2 rows stay filled
            for (let i = 1; i <= CENTER_ROW_OFFSET + 1; i++) {
              newReel.push(students[(winnerIndex + i) % count]);
            }

            // Remember the final 5 visible rows (with winner dead center) for the next spin
            lastVisibleSliceRef.current = newReel.slice(
              targetIndex - CENTER_ROW_OFFSET,
              targetIndex - CENTER_ROW_OFFSET + VISIBLE_ROWS
            );

            setLockedWinnerId(null);
            setIsRolling(true);
            setReelItems(newReel);

            const targetScrollY = (targetIndex - CENTER_ROW_OFFSET) * ITEM_HEIGHT;
            const startTime = performance.now();
            let lastStepIdx = CENTER_ROW_OFFSET;

            // Start animation on next frame so DOM has the new reel rendered
            animFrameRef.current = requestAnimationFrame(() => {
              if (stripRef.current) {
                stripRef.current.style.transform = 'translate3d(0, 0px, 0)';
              }

              const step = (now: number) => {
                const elapsed = now - startTime;
                const progress = Math.min(elapsed / WHEEL_SPIN_DURATION_MS, 1);
                const eased = easeOutCubic(progress);
                const currentY = targetScrollY * eased;

                if (stripRef.current) {
                  stripRef.current.style.transform = `translate3d(0, -${currentY}px, 0)`;
                }

                // Trigger crisp tick sound on every row crossing the center line
                const currentStepIdx = Math.floor(
                  (currentY + ITEM_HEIGHT / 2) / ITEM_HEIGHT
                );
                if (currentStepIdx !== lastStepIdx) {
                  if (tickEnabledRef.current) {
                    playTickSound();
                  }
                  lastStepIdx = currentStepIdx;
                }

                if (progress < 1) {
                  animFrameRef.current = requestAnimationFrame(step);
                } else {
                  if (stripRef.current) {
                    stripRef.current.style.transform = `translate3d(0, -${targetScrollY}px, 0)`;
                  }
                  animFrameRef.current = null;
                  setLockedWinnerId(winner.id);
                  setIsRolling(false);
                  resolve();
                }
              };

              animFrameRef.current = requestAnimationFrame(step);
            });
          }),
      }),
      [students]
    );

    const displayReel = reelItems.length > 0 ? reelItems : idleReel;

    return (
      <div className="w-full max-w-3xl mx-auto select-none">
        {/* Neo-Brutalist Slot Machine Cabinet */}
        <div className="bg-white rounded-[26px] border-[3px] border-[#161616] shadow-[8px_8px_0_#161616] overflow-hidden">
          {/* Cabinet Top Bar */}
          <div
            className="px-6 py-4 border-b-[3px] border-[#161616] flex items-center justify-between"
            style={{ backgroundColor: primaryColor }}
          >
            <div className="flex items-center gap-2.5">
              <span className="w-3.5 h-3.5 rounded-full bg-white border-2 border-[#161616]" />
              <span className="w-3.5 h-3.5 rounded-full bg-[#FEF08A] border-2 border-[#161616]" />
              <span className="w-3.5 h-3.5 rounded-full bg-[#06c755] border-2 border-[#161616]" />
            </div>

            <span className="px-5 py-1 rounded-full bg-white border-2 border-[#161616] shadow-[3px_3px_0_#161616] text-sm sm:text-base font-extrabold text-[#161616]">
              {isRolling ? 'กำลังสุ่มรายชื่อ...' : `ตู้สุ่มรายชื่อ • ${stationName}`}
            </span>

            <Sparkles className="w-5 h-5 text-white" />
          </div>

          {/* Slot Drum Viewport */}
          <div className="p-5 sm:p-6 bg-[#f7f7f2]">
            {students.length === 0 && lockedWinnerId === null ? (
              <div
                className="w-full rounded-[18px] border-[3px] border-[#161616] flex items-center justify-center text-center px-6"
                style={{ height: `${VIEWPORT_HEIGHT}px`, backgroundColor: lightColor }}
              >
                <p className="text-xl sm:text-2xl font-extrabold text-[#555555]">
                  ไม่มีรายชื่อนักเรียนคงเหลือ
                </p>
              </div>
            ) : (
              <div
                className="relative w-full rounded-[18px] border-[3px] border-[#161616] bg-white overflow-hidden"
                style={{ height: `${VIEWPORT_HEIGHT}px` }}
                aria-label="ตู้สล็อตสุ่มรายชื่อนักเรียน"
              >
                {/* Center Selection Highlight Band */}
                <div
                  className={`absolute left-0 right-0 z-10 pointer-events-none border-y-[3px] border-[#161616] transition-colors ${
                    lockedWinnerId !== null ? 'animate-lock-in' : ''
                  }`}
                  style={{
                    top: `${CENTER_ROW_OFFSET * ITEM_HEIGHT}px`,
                    height: `${ITEM_HEIGHT}px`,
                    backgroundColor: `${primaryColor}1F`,
                  }}
                >
                  {/* Left Pointer Arrow */}
                  <div
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-0 h-0 border-t-[15px] border-t-transparent border-b-[15px] border-b-transparent border-l-[20px]"
                    style={{ borderLeftColor: primaryColor }}
                  />
                  {/* Right Pointer Arrow */}
                  <div
                    className="absolute right-0 top-1/2 -translate-y-1/2 w-0 h-0 border-t-[15px] border-t-transparent border-b-[15px] border-b-transparent border-r-[20px]"
                    style={{ borderRightColor: primaryColor }}
                  />
                </div>

                {/* Top & Bottom Dim Overlays for Depth */}
                <div
                  className="absolute top-0 left-0 right-0 z-10 pointer-events-none bg-white/70 border-b border-[#161616]/10"
                  style={{ height: `${ITEM_HEIGHT}px` }}
                />
                <div
                  className="absolute bottom-0 left-0 right-0 z-10 pointer-events-none bg-white/70 border-t border-[#161616]/10"
                  style={{ height: `${ITEM_HEIGHT}px` }}
                />

                {/* Moving Name Strip */}
                <div
                  ref={stripRef}
                  className="will-change-transform"
                  style={{ transform: 'translate3d(0, 0px, 0)' }}
                >
                  {displayReel.map((st, idx) => (
                    <div
                      key={`${st.id}-${idx}`}
                      className="px-10 flex items-center justify-center text-center border-b border-[#161616]/10"
                      style={{ height: `${ITEM_HEIGHT}px` }}
                    >
                      <span className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#161616] truncate max-w-full">
                        {st.full_name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
);
