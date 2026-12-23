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

const VISIBLE_ROWS = 5;
const CENTER_ROW_OFFSET = 2; // 0, 1, [2], 3, 4

function getResponsiveItemHeight(): number {
  if (typeof window === 'undefined') return 72;
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (h < 540) return 46; // Landscape mobile
  if (h < 690 || w < 380) return 54; // Small portrait phone (e.g. iPhone SE)
  if (w < 640 || h < 780) return 64; // Standard phone / compact laptop
  return 84; // Tablet / Desktop
}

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

    const [itemHeight, setItemHeight] = useState<number>(getResponsiveItemHeight);
    const itemHeightRef = useRef<number>(itemHeight);
    const lockedTargetIndexRef = useRef<number | null>(null);

    const [isRolling, setIsRolling] = useState(false);
    const [lockedWinnerId, setLockedWinnerId] = useState<number | null>(null);
    const [reelItems, setReelItems] = useState<Student[]>([]);
    const lastVisibleSliceRef = useRef<Student[]>([]);

    useEffect(() => {
      tickEnabledRef.current = tickSoundEnabled;
    }, [tickSoundEnabled]);

    // Dynamically adjust slot row height on screen resize / orientation change
    useEffect(() => {
      const handleResize = () => {
        const nextHeight = getResponsiveItemHeight();
        itemHeightRef.current = nextHeight;
        setItemHeight(nextHeight);
        // Keep locked winner perfectly centered after orientation change
        if (lockedTargetIndexRef.current !== null && stripRef.current && !isRolling) {
          const y = (lockedTargetIndexRef.current - CENTER_ROW_OFFSET) * nextHeight;
          stripRef.current.style.transform = `translate3d(0, -${y}px, 0)`;
        }
      };

      window.addEventListener('resize', handleResize);
      window.addEventListener('orientationchange', handleResize);
      return () => {
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('orientationchange', handleResize);
      };
    }, [isRolling]);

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
        lockedTargetIndexRef.current = null;
        setReelItems([]);
        lastVisibleSliceRef.current = [];
        if (stripRef.current) {
          stripRef.current.style.transform = 'translate3d(0, 0px, 0)';
        }
        return;
      }
      if (lockedWinnerId !== null) return;

      lockedTargetIndexRef.current = null;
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
            const totalSteps = 44;
            const newReel: Student[] = [];

            const startSlice =
              lastVisibleSliceRef.current.length === VISIBLE_ROWS
                ? lastVisibleSliceRef.current
                : Array.from({ length: VISIBLE_ROWS }, (_, i) => students[i % count]);

            for (let i = 0; i < VISIBLE_ROWS; i++) {
              newReel.push(startSlice[i]);
            }

            for (let i = VISIBLE_ROWS; i < totalSteps; i++) {
              let pick = students[Math.floor(Math.random() * count)];
              if (count > 1 && pick.id === newReel[i - 1]?.id) {
                pick = students[(students.indexOf(pick) + 1) % count];
              }
              newReel.push(pick);
            }

            const targetIndex = totalSteps;
            newReel.push(winner);

            for (let i = 1; i <= CENTER_ROW_OFFSET + 1; i++) {
              newReel.push(students[(winnerIndex + i) % count]);
            }

            lastVisibleSliceRef.current = newReel.slice(
              targetIndex - CENTER_ROW_OFFSET,
              targetIndex - CENTER_ROW_OFFSET + VISIBLE_ROWS
            );
            lockedTargetIndexRef.current = targetIndex;

            setLockedWinnerId(null);
            setIsRolling(true);
            setReelItems(newReel);

            const startTime = performance.now();
            let lastStepIdx = CENTER_ROW_OFFSET;

            animFrameRef.current = requestAnimationFrame(() => {
              if (stripRef.current) {
                stripRef.current.style.transform = 'translate3d(0, 0px, 0)';
              }

              const step = (now: number) => {
                const currentItemHeight = itemHeightRef.current;
                const targetScrollY = (targetIndex - CENTER_ROW_OFFSET) * currentItemHeight;
                const elapsed = now - startTime;
                const progress = Math.min(elapsed / WHEEL_SPIN_DURATION_MS, 1);
                const eased = easeOutCubic(progress);
                const currentY = targetScrollY * eased;

                if (stripRef.current) {
                  stripRef.current.style.transform = `translate3d(0, -${currentY}px, 0)`;
                }

                const currentStepIdx = Math.floor(
                  (currentY + currentItemHeight / 2) / currentItemHeight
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
                  const finalY = (targetIndex - CENTER_ROW_OFFSET) * itemHeightRef.current;
                  if (stripRef.current) {
                    stripRef.current.style.transform = `translate3d(0, -${finalY}px, 0)`;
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
    const viewportHeight = itemHeight * VISIBLE_ROWS;
    const pointerSize = itemHeight <= 54 ? 10 : itemHeight <= 64 ? 12 : 15;
    const pointerWidth = itemHeight <= 54 ? 14 : itemHeight <= 64 ? 16 : 20;

    return (
      <div className="w-full max-w-3xl mx-auto select-none">
        {/* Neo-Brutalist Slot Machine Cabinet */}
        <div className="bg-white rounded-[20px] sm:rounded-[26px] border-[3px] border-[#161616] shadow-[5px_5px_0_#161616] sm:shadow-[8px_8px_0_#161616] overflow-hidden">
          {/* Cabinet Top Bar */}
          <div
            className="px-3.5 sm:px-6 py-2.5 sm:py-4 border-b-[3px] border-[#161616] flex items-center justify-between gap-2"
            style={{ backgroundColor: primaryColor }}
          >
            <div className="hidden xs:flex sm:flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <span className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full bg-white border-2 border-[#161616]" />
              <span className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full bg-[#FEF08A] border-2 border-[#161616]" />
              <span className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full bg-[#06c755] border-2 border-[#161616]" />
            </div>

            <span className="px-3.5 sm:px-5 py-0.5 sm:py-1 rounded-full bg-white border-2 border-[#161616] shadow-[2px_2px_0_#161616] sm:shadow-[3px_3px_0_#161616] text-xs sm:text-base font-extrabold text-[#161616] truncate max-w-full">
              {isRolling ? 'กำลังสุ่มรายชื่อ...' : `ตู้สุ่มรายชื่อ • ${stationName}`}
            </span>

            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-white shrink-0" />
          </div>

          {/* Slot Drum Viewport */}
          <div className="p-3 sm:p-5 md:p-6 bg-[#f7f7f2]">
            {students.length === 0 && lockedWinnerId === null ? (
              <div
                className="w-full rounded-[14px] sm:rounded-[18px] border-[3px] border-[#161616] flex items-center justify-center text-center px-4 sm:px-6"
                style={{ height: `${viewportHeight}px`, backgroundColor: lightColor }}
              >
                <p className="text-base sm:text-xl md:text-2xl font-extrabold text-[#555555]">
                  ไม่มีรายชื่อนักเรียนคงเหลือ
                </p>
              </div>
            ) : (
              <div
                className="relative w-full rounded-[14px] sm:rounded-[18px] border-[3px] border-[#161616] bg-white overflow-hidden"
                style={{ height: `${viewportHeight}px` }}
                aria-label="ตู้สล็อตสุ่มรายชื่อนักเรียน"
              >
                {/* Center Selection Highlight Band */}
                <div
                  className={`absolute left-0 right-0 z-10 pointer-events-none border-y-[3px] border-[#161616] transition-colors ${
                    lockedWinnerId !== null ? 'animate-lock-in' : ''
                  }`}
                  style={{
                    top: `${CENTER_ROW_OFFSET * itemHeight}px`,
                    height: `${itemHeight}px`,
                    backgroundColor: `${primaryColor}1F`,
                  }}
                >
                  {/* Left Pointer Arrow */}
                  <div
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-0 h-0 border-t-transparent border-b-transparent"
                    style={{
                      borderTopWidth: `${pointerSize}px`,
                      borderBottomWidth: `${pointerSize}px`,
                      borderLeftWidth: `${pointerWidth}px`,
                      borderLeftColor: primaryColor,
                    }}
                  />
                  {/* Right Pointer Arrow */}
                  <div
                    className="absolute right-0 top-1/2 -translate-y-1/2 w-0 h-0 border-t-transparent border-b-transparent"
                    style={{
                      borderTopWidth: `${pointerSize}px`,
                      borderBottomWidth: `${pointerSize}px`,
                      borderRightWidth: `${pointerWidth}px`,
                      borderRightColor: primaryColor,
                    }}
                  />
                </div>

                {/* Top & Bottom Dim Overlays for Depth */}
                <div
                  className="absolute top-0 left-0 right-0 z-10 pointer-events-none bg-white/70 border-b border-[#161616]/10"
                  style={{ height: `${itemHeight}px` }}
                />
                <div
                  className="absolute bottom-0 left-0 right-0 z-10 pointer-events-none bg-white/70 border-t border-[#161616]/10"
                  style={{ height: `${itemHeight}px` }}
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
                      className="px-6 sm:px-10 flex items-center justify-center text-center border-b border-[#161616]/10"
                      style={{ height: `${itemHeight}px` }}
                    >
                      <span className="text-lg sm:text-2xl md:text-3xl lg:text-4xl font-extrabold text-[#161616] truncate max-w-full">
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
