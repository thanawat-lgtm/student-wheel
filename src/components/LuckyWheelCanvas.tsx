import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import type { Student } from '../types/database';
import { WHEEL_SPIN_DURATION_MS } from '../constants/stations';
import { playTickSound } from '../lib/audio';

export interface LuckyWheelHandle {
  spinToWinner: (winnerIndex: number) => Promise<void>;
}

interface LuckyWheelCanvasProps {
  students: Student[];
  primaryColor: string;
  altColor: string;
  lightColor: string;
  tickSoundEnabled: boolean;
}

const TAU = Math.PI * 2;
const INK_COLOR = '#161616';

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(2, maxChars - 1))}…`;
}

export const LuckyWheelCanvas = forwardRef<LuckyWheelHandle, LuckyWheelCanvasProps>(
  function LuckyWheelCanvas(
    { students, primaryColor, altColor, lightColor, tickSoundEnabled },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const rotationRef = useRef<number>(0);
    const animFrameRef = useRef<number | null>(null);
    const tickEnabledRef = useRef<boolean>(tickSoundEnabled);

    useEffect(() => {
      tickEnabledRef.current = tickSoundEnabled;
    }, [tickSoundEnabled]);

    const drawWheel = (rotation: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const size = canvas.clientWidth || 360;
      if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2 - 3;
      const cy = size / 2 - 3;
      const outerRadius = size / 2 - 18;
      const count = students.length;

      // Neo-Brutalist Hard Offset Shadow Circle
      ctx.beginPath();
      ctx.arc(cx + 6, cy + 6, outerRadius + 9, 0, TAU);
      ctx.fillStyle = INK_COLOR;
      ctx.fill();

      // Outer Crisp White Rim + Ink Border
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius + 9, 0, TAU);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();

      if (count === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, outerRadius, 0, TAU);
        ctx.fillStyle = lightColor;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = INK_COLOR;
        ctx.stroke();

        ctx.fillStyle = INK_COLOR;
        ctx.font = '700 18px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ไม่มีรายชื่อนักเรียนคงเหลือ', cx, cy);
        ctx.restore();
        return;
      }

      const sliceAngle = TAU / count;

      // Draw slices
      for (let i = 0; i < count; i++) {
        const startAngle = rotation + i * sliceAngle;
        const endAngle = startAngle + sliceAngle;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, outerRadius, startAngle, endAngle);
        ctx.closePath();

        if (count % 2 === 1 && i === count - 1) {
          ctx.fillStyle = '#161616';
        } else {
          ctx.fillStyle = i % 2 === 0 ? primaryColor : altColor;
        }
        ctx.fill();

        // Crisp dark Neo-Brutalist slice divider
        ctx.lineWidth = count > 24 ? 1.2 : 2;
        ctx.strokeStyle = INK_COLOR;
        ctx.stroke();

        // Slice label
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(startAngle + sliceAngle / 2);

        const fontSize =
          count <= 8 ? 15 : count <= 14 ? 13 : count <= 24 ? 11 : 9.5;
        const maxChars = count <= 10 ? 18 : count <= 18 ? 15 : 12;

        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${fontSize}px "IBM Plex Sans Thai", sans-serif`;
        ctx.fillText(truncateLabel(students[i].full_name, maxChars), outerRadius - 14, 0);
        ctx.restore();
      }

      // Inner ring stroke around wheel slices
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, TAU);
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();

      // Outer peg dots on slice boundaries
      if (count <= 36) {
        for (let i = 0; i < count; i++) {
          const pegAngle = rotation + i * sliceAngle;
          const px = cx + Math.cos(pegAngle) * (outerRadius + 4.5);
          const py = cy + Math.sin(pegAngle) * (outerRadius + 4.5);
          ctx.beginPath();
          ctx.arc(px, py, 2.5, 0, TAU);
          ctx.fillStyle = INK_COLOR;
          ctx.fill();
        }
      }

      // Solid Neo-Brutalist center hub
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 2, 28, 0, TAU);
      ctx.fillStyle = INK_COLOR;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, TAU);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, TAU);
      ctx.fillStyle = primaryColor;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();

      ctx.restore();
    };

    useEffect(() => {
      drawWheel(rotationRef.current);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [students, primaryColor, altColor, lightColor]);

    useEffect(() => {
      const handleResize = () => drawWheel(rotationRef.current);
      window.addEventListener('resize', handleResize);
      return () => {
        window.removeEventListener('resize', handleResize);
        if (animFrameRef.current !== null) {
          cancelAnimationFrame(animFrameRef.current);
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [students, primaryColor, altColor, lightColor]);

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

            const sliceAngle = TAU / count;
            const randomOffset = (0.2 + Math.random() * 0.6) * sliceAngle;
            const desiredMod =
              (((-Math.PI / 2 - (winnerIndex * sliceAngle + randomOffset)) % TAU) + TAU) % TAU;

            const startRotation = rotationRef.current;
            const currentMod = ((startRotation % TAU) + TAU) % TAU;
            const deltaMod = (desiredMod - currentMod + TAU) % TAU;

            const extraSpins = 6 + Math.floor(Math.random() * 3);
            const totalDelta = extraSpins * TAU + deltaMod;
            const targetRotation = startRotation + totalDelta;

            const startTime = performance.now();
            let lastSliceIdx = -1;

            const step = (now: number) => {
              const elapsed = now - startTime;
              const progress = Math.min(elapsed / WHEEL_SPIN_DURATION_MS, 1);
              const eased = easeOutCubic(progress);
              const currentRot = startRotation + totalDelta * eased;

              rotationRef.current = currentRot;
              drawWheel(currentRot);

              const pointerAngle = (((-Math.PI / 2 - currentRot) % TAU) + TAU) % TAU;
              const currentSliceIdx = Math.floor(pointerAngle / sliceAngle) % count;
              if (currentSliceIdx !== lastSliceIdx) {
                if (lastSliceIdx !== -1 && tickEnabledRef.current) {
                  playTickSound();
                }
                lastSliceIdx = currentSliceIdx;
              }

              if (progress < 1) {
                animFrameRef.current = requestAnimationFrame(step);
              } else {
                rotationRef.current = targetRotation;
                drawWheel(targetRotation);
                animFrameRef.current = null;
                resolve();
              }
            };

            animFrameRef.current = requestAnimationFrame(step);
          }),
      }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [students, primaryColor, altColor, lightColor]
    );

    return (
      <div className="relative w-full max-w-[380px] sm:max-w-[440px] aspect-square mx-auto select-none">
        {/* Bold Neo-Brutalist Top Pointer */}
        <div
          className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none"
          aria-hidden="true"
        >
          <svg width="38" height="36" viewBox="0 0 38 36" fill="none">
            <path
              d="M19 33L4 5H34L19 33Z"
              fill="#5b2eff"
              stroke="#161616"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          aria-label="วงล้อสุ่มรายชื่อนักเรียน"
        />
      </div>
    );
  }
);
