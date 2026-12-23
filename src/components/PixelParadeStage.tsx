import { useEffect, useRef } from 'react';

interface PixelParadeStageProps {
  expectedStationsCount: number;
  pendingCount: number;
}

const W = 320;
const H = 180;

const STATION_COLORS = [
  '#E11D48', // อ.1-3
  '#EA580C', // ป.1
  '#D97706', // ป.2
  '#059669', // ป.3
  '#0284C7', // ป.4
  '#4F46E5', // ป.5
  '#7C3AED', // ป.6
];

interface Balloon {
  x: number;
  y: number;
  speed: number;
  color: string;
  phase: number;
}

interface ConfettiBit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
}

export function PixelParadeStage({
  expectedStationsCount,
  pendingCount,
}: PixelParadeStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;

    let frame = 0;
    let rafId = 0;

    const px = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };

    // Floating balloons rising into the sky
    const balloons: Balloon[] = Array.from({ length: 7 }, (_, i) => ({
      x: 24 + i * 44,
      y: (i * 31) % H,
      speed: 0.16 + (i % 3) * 0.06,
      color: STATION_COLORS[i % STATION_COLORS.length],
      phase: i * 1.1,
    }));

    // Festive confetti sparkles
    const confettiBits: ConfettiBit[] = Array.from({ length: 30 }, (_, i) => ({
      x: (i * 17) % W,
      y: (i * 23) % H,
      vx: -0.1 + (i % 3) * 0.08,
      vy: 0.16 + (i % 4) * 0.05,
      color: [...STATION_COLORS, '#FACC15', '#FFFFFF'][i % 9],
      size: i % 3 === 0 ? 2 : 1,
    }));

    // Draw chunky black-outlined Chibi Drum Major (ดรัมเมเยอร์ควงคทา)
    const drawDrumMajor = (x: number, y: number, stepTick: number) => {
      const step = stepTick % 2 === 0 ? 1 : -1;
      const bounce = stepTick % 2 === 0 ? 0 : -1;
      const rx = Math.round(x);
      const ry = Math.round(y + bounce);

      // Shadow
      px(rx - 5, Math.round(y) + 8, 10, 3, 'rgba(22,22,22,0.28)');

      // Tall Plumed Shako Hat
      px(rx - 4, ry - 20, 8, 6, '#161616');
      px(rx - 3, ry - 19, 6, 4, '#5b2eff');
      px(rx - 1, ry - 23, 3, 3, '#FACC15'); // golden plume
      px(rx - 3, ry - 16, 6, 1, '#FACC15'); // hat trim

      // Chibi Head
      px(rx - 5, ry - 14, 10, 8, '#161616');
      px(rx - 4, ry - 13, 8, 6, '#FDE68A');
      px(rx + 1, ry - 11, 1, 2, '#161616');
      px(rx + 3, ry - 11, 1, 2, '#161616');

      // Royal Jacket with Gold Epaulettes
      px(rx - 5, ry - 6, 10, 8, '#161616');
      px(rx - 4, ry - 5, 8, 6, '#FFFFFF');
      px(rx - 4, ry - 5, 8, 2, '#5b2eff');
      px(rx - 1, ry - 3, 2, 4, '#FACC15'); // gold buttons

      // Legs & Boots
      px(rx - 4 + step, ry + 2, 3, 6, '#161616');
      px(rx - 3 + step, ry + 2, 2, 3, '#5b2eff');
      px(rx + 1 - step, ry + 2, 3, 6, '#161616');
      px(rx + 1 - step, ry + 2, 2, 3, '#5b2eff');

      // Spinning Golden Baton tossed in the air!
      const batonArc = Math.abs(Math.sin(frame * 0.08)) * 14;
      const bx = rx + 8;
      const by = ry - 10 - batonArc;
      const rot = Math.floor(frame / 4) % 4;
      if (rot === 0 || rot === 2) {
        px(bx - 1, by - 5, 2, 10, '#161616');
        px(bx, by - 4, 1, 8, '#FACC15');
        px(bx - 1, by - 6, 3, 2, '#FFFFFF');
        px(bx - 1, by + 4, 3, 2, '#FFFFFF');
      } else {
        px(bx - 5, by - 1, 10, 2, '#161616');
        px(bx - 4, by, 8, 1, '#FACC15');
        px(bx - 6, by - 1, 2, 3, '#FFFFFF');
        px(bx + 4, by - 1, 2, 3, '#FFFFFF');
      }
    };

    // Draw Marching Flag Bearer (นักเรียนถือธงกีฬาสี)
    const drawFlagBearer = (
      x: number,
      y: number,
      color: string,
      hairColor: string,
      stepTick: number,
      wavePhase: number
    ) => {
      const step = stepTick % 2 === 0 ? 1 : -1;
      const bounce = stepTick % 2 === 0 ? 0 : -1;
      const rx = Math.round(x);
      const ry = Math.round(y + bounce);

      // Shadow
      px(rx - 5, Math.round(y) + 8, 10, 3, 'rgba(22,22,22,0.28)');

      // Flagpole + Waving Color Flag
      const poleX = rx + 5;
      px(poleX, ry - 26, 2, 28, '#161616');
      px(poleX, ry - 25, 1, 26, '#E2E8F0');
      const wave = Math.round(Math.sin(frame * 0.16 + wavePhase));
      // Waving flag cloth with crisp black border
      px(poleX + 2, ry - 26, 13, 10, '#161616');
      px(poleX + 2, ry - 25, 6, 8, color);
      px(poleX + 8, ry - 25 + wave, 6, 8, color);
      px(poleX + 4, ry - 22, 3, 2, '#FFFFFF'); // emblem dot

      // Chibi Head
      px(rx - 5, ry - 14, 10, 8, '#161616');
      px(rx - 4, ry - 13, 8, 3, hairColor);
      px(rx - 4, ry - 10, 8, 4, '#FDE68A');
      px(rx + 1, ry - 9, 1, 2, '#161616');
      px(rx + 3, ry - 9, 1, 2, '#161616');

      // Sports Day Jersey
      px(rx - 5, ry - 6, 10, 7, '#161616');
      px(rx - 4, ry - 5, 8, 5, color);
      px(rx - 1, ry - 5, 2, 5, '#FFFFFF');

      // Shorts + Marching Legs
      px(rx - 4, ry + 1, 8, 3, '#161616');
      px(rx - 4 + step, ry + 4, 3, 4, '#161616');
      px(rx - 3 + step, ry + 4, 2, 2, '#FFFFFF');
      px(rx + 1 - step, ry + 4, 3, 4, '#161616');
      px(rx + 1 - step, ry + 4, 2, 2, '#FFFFFF');
    };

    // Draw Marching Drummer (ตีกลองวงโยธวาทิต)
    const drawDrummer = (x: number, y: number, color: string, stepTick: number) => {
      const step = stepTick % 2 === 0 ? 1 : -1;
      const bounce = stepTick % 2 === 0 ? 0 : -1;
      const rx = Math.round(x);
      const ry = Math.round(y + bounce);

      px(rx - 5, Math.round(y) + 8, 10, 3, 'rgba(22,22,22,0.28)');

      // Head
      px(rx - 5, ry - 14, 10, 8, '#161616');
      px(rx - 4, ry - 13, 8, 3, '#161616');
      px(rx - 4, ry - 10, 8, 4, '#FDE68A');
      px(rx + 1, ry - 9, 1, 2, '#161616');
      px(rx + 3, ry - 9, 1, 2, '#161616');

      // Jersey
      px(rx - 5, ry - 6, 10, 7, '#161616');
      px(rx - 4, ry - 5, 8, 5, color);

      // Marching Snare Drum in front
      px(rx + 1, ry - 4, 9, 7, '#161616');
      px(rx + 2, ry - 3, 7, 5, '#FFFFFF');
      px(rx + 2, ry - 1, 7, 2, '#E11D48');

      // Legs
      px(rx - 4 + step, ry + 1, 3, 7, '#161616');
      px(rx + 1 - step, ry + 1, 3, 7, '#161616');
    };

    // Draw Foreground Chibi Cheerleader with Pom-Poms (กองเชียร์ถือพู่ปอมๆ!)
    const drawCheerleader = (
      x: number,
      y: number,
      color: string,
      pomColor: string,
      idx: number
    ) => {
      // Wave jump choreography across all 7 cheerleaders!
      const waveBeat = Math.floor((frame + idx * 7) / 14) % 4;
      const isJumping = waveBeat === 1;
      const armsUp = waveBeat === 1 || waveBeat === 2;
      const rx = Math.round(x);
      const ry = Math.round(y - (isJumping ? 5 : 0));

      // Ground shadow
      px(rx - 5, Math.round(y) + 8, 10, 3, 'rgba(22,22,22,0.28)');

      // Ponytails / Hair
      px(rx - 6, ry - 13, 12, 8, '#161616');
      px(rx - 5, ry - 14, 10, 8, '#161616');
      px(rx - 4, ry - 13, 8, 3, idx % 2 === 0 ? '#3F2305' : '#161616');
      px(rx - 6, ry - 12, 2, 4, color); // hair ribbon left
      px(rx + 4, ry - 12, 2, 4, color); // hair ribbon right

      // Cute Face
      px(rx - 4, ry - 10, 8, 4, '#FDE68A');
      px(rx - 2, ry - 9, 1, 2, '#161616');
      px(rx + 2, ry - 9, 1, 2, '#161616');
      px(rx - 3, ry - 7, 1, 1, '#FB7185'); // rosy cheek
      px(rx + 3, ry - 7, 1, 1, '#FB7185');

      // Cheer Uniform & Pleated Skirt
      px(rx - 5, ry - 6, 10, 6, '#161616');
      px(rx - 4, ry - 5, 8, 4, color);
      px(rx - 2, ry - 5, 4, 2, '#FFFFFF');
      // Skirt
      px(rx - 6, ry, 12, 4, '#161616');
      px(rx - 5, ry + 1, 10, 2, color);
      px(rx - 2, ry + 1, 1, 2, '#FFFFFF');
      px(rx + 2, ry + 1, 1, 2, '#FFFFFF');

      // Legs
      const legSpread = isJumping ? 1 : 0;
      px(rx - 4 - legSpread, ry + 4, 3, 4, '#161616');
      px(rx - 3 - legSpread, ry + 4, 2, 2, '#FFFFFF');
      px(rx + 1 + legSpread, ry + 4, 3, 4, '#161616');
      px(rx + 1 + legSpread, ry + 4, 2, 2, '#FFFFFF');

      // Fluffy Pixel Pom-Poms in both hands!
      const pomY = armsUp ? ry - 11 : ry - 4;
      const pomShake = Math.floor(frame / 4) % 2;
      // Left pom-pom
      px(rx - 10, pomY + pomShake, 6, 6, '#161616');
      px(rx - 9, pomY + 1 + pomShake, 4, 4, pomColor);
      px(rx - 8, pomY + 2 + pomShake, 2, 2, '#FFFFFF');
      // Right pom-pom
      px(rx + 4, pomY - pomShake, 6, 6, '#161616');
      px(rx + 5, pomY + 1 - pomShake, 4, 4, pomColor);
      px(rx + 6, pomY + 2 - pomShake, 2, 2, '#FFFFFF');
    };

    const render = () => {
      frame += 1;
      const stepTick = Math.floor(frame / 10);
      const crowdJump = Math.floor(frame / 12) % 2;

      // 1. Bright Festival Sky
      px(0, 0, W, 52, '#60A5FA');
      px(0, 34, W, 18, '#93C5FD');

      // Drifting 8-bit clouds
      const c1 = ((frame * 0.14) % (W + 50)) - 35;
      const c2 = ((frame * 0.09 + 170) % (W + 50)) - 35;
      const drawCloud = (cx: number, cy: number) => {
        px(cx, cy, 24, 6, '#FFFFFF');
        px(cx + 5, cy - 4, 14, 4, '#FFFFFF');
        px(cx + 3, cy + 6, 18, 1, '#DBEAFE');
      };
      drawCloud(c1, 12);
      drawCloud(c2, 20);

      // Rising Colorful Pixel Balloons in Sky
      balloons.forEach((b) => {
        b.y -= b.speed;
        if (b.y < -18) {
          b.y = H + 12;
        }
        const bx = Math.round(b.x + Math.sin(frame * 0.04 + b.phase) * 5);
        const by = Math.round(b.y);
        // String
        px(bx, by + 6, 1, 7, 'rgba(22,22,22,0.45)');
        // Balloon body
        px(bx - 3, by - 4, 7, 10, '#161616');
        px(bx - 4, by - 2, 9, 6, '#161616');
        px(bx - 3, by - 2, 7, 6, b.color);
        px(bx - 2, by - 3, 5, 8, b.color);
        px(bx - 2, by - 2, 2, 2, '#FFFFFF'); // shine
      });

      // Colorful Triangular Festival Bunting Flags (ธงราวงานกีฬาสี)
      px(0, 28, W, 1, '#161616');
      for (let i = 0; i < 20; i++) {
        const fx = i * 16 + 2;
        const sway = Math.round(Math.sin(frame * 0.08 + i) * 1);
        const col = STATION_COLORS[i % STATION_COLORS.length];
        px(fx, 29, 10, 2, col);
        px(fx + 1 + sway, 31, 8, 2, col);
        px(fx + 3 + sway, 33, 4, 2, col);
        px(fx + 4 + sway, 35, 2, 1, '#161616');
      }

      // 2. Stadium Grandstand & Cheering Spectators
      px(0, 44, W, 28, '#334155');
      px(0, 44, W, 2, '#161616');
      px(0, 70, W, 2, '#161616');
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 44; col++) {
          const sx = 5 + col * 7;
          const jump = (col + row) % 3 === crowdJump ? 2 : 0;
          const sy = 48 + row * 7 - jump;
          const c = STATION_COLORS[(col + row * 2) % STATION_COLORS.length];
          px(sx, sy, 4, 2, '#FDE68A');
          px(sx, sy + 2, 4, 4, c);
        }
      }

      // Colorful Sports Day Fence Banner
      px(0, 72, W, 7, '#FFFFFF');
      px(0, 78, W, 1, '#161616');
      for (let i = 0; i < 14; i++) {
        px(3 + i * 23, 73, 18, 4, STATION_COLORS[i % STATION_COLORS.length]);
      }

      // 3. Red Brick Parade Track (ลู่เดินพาเหรด)
      px(0, 79, W, 42, '#D97757');
      px(0, 81, W, 1, 'rgba(255,255,255,0.65)');
      px(0, 99, W, 1, 'rgba(255,255,255,0.45)');
      px(0, 118, W, 2, '#FFFFFF');
      px(0, 120, W, 2, '#161616');

      // 4. Lush Green Foreground Field (สนามหญ้าสำหรับกองเชียร์)
      for (let i = 0; i < 16; i++) {
        px(i * 20, 122, 20, H - 122, i % 2 === 0 ? '#4EB390' : '#3FA280');
      }

      // 5. Marching Parade Loop across the Red Track (left -> right continuously!)
      const PARADE_SPAN = 460;
      const baseScroll = (frame * 0.55) % PARADE_SPAN;
      const wrapX = (offset: number) => {
        const raw = (baseScroll - offset + PARADE_SPAN) % PARADE_SPAN;
        return raw - 40;
      };

      // Drum Major leading
      drawDrumMajor(wrapX(0), 104, stepTick);

      // 7 Flag Bearers representing all 7 stations!
      const hairPalette = ['#161616', '#4A2C2A', '#78350F', '#161616', '#3F2305', '#161616', '#5C3A21'];
      STATION_COLORS.forEach((col, i) => {
        const rowY = i % 2 === 0 ? 96 : 108;
        drawFlagBearer(wrapX(36 + i * 32), rowY, col, hairPalette[i], stepTick + i, i);
      });

      // 2 Marching Drummers following the flags
      drawDrummer(wrapX(272), 98, '#5b2eff', stepTick);
      drawDrummer(wrapX(304), 108, '#06c755', stepTick + 1);

      // 6. Foreground Cheerleaders Squad (7 Cheerleaders in all 7 colors!)
      const pomColors = ['#FEF08A', '#FFFFFF', '#FEF08A', '#FFFFFF', '#FEF08A', '#FFFFFF', '#FEF08A'];
      STATION_COLORS.forEach((col, i) => {
        const cx = 34 + i * 42;
        const cy = 152 + (i % 2 === 0 ? 0 : 4);
        drawCheerleader(cx, cy, col, pomColors[i], i);
      });

      // 7. Festive Falling Confetti
      confettiBits.forEach((c) => {
        c.x += c.vx;
        c.y += c.vy;
        if (c.y > H) {
          c.y = -2;
          c.x = (c.x + 37) % W;
        }
        if (c.x < 0) c.x = W;
        if (c.x > W) c.x = 0;
        px(c.x, c.y, c.size, c.size, c.color);
      });

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="animate-stage-slide-up flex-1 flex flex-col rounded-[18px] sm:rounded-[22px] border-[3px] border-[#161616] shadow-[5px_5px_0_#161616] sm:shadow-[6px_6px_0_#161616] overflow-hidden bg-white">
      {/* Full-bleed Pixel Sports Day Parade & Cheerleaders Canvas */}
      <div className="relative flex-1 min-h-[210px] sm:min-h-[280px] bg-[#60A5FA] border-b-[3px] border-[#161616] flex items-center justify-center overflow-hidden">
        {/* Crisp Vector Title Banner Overlay ("หูกวางเกมส์") */}
        <div className="absolute top-2.5 sm:top-4 xl:top-5 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
          <div className="inline-flex items-center gap-2 sm:gap-3 px-4 sm:px-7 py-1.5 sm:py-2 rounded-full bg-[#161616] border-[2.5px] sm:border-[3px] border-white shadow-[3px_3px_0_#161616] sm:shadow-[4px_4px_0_#161616]">
            <span className="flex items-center gap-1 sm:gap-1.5">
              <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#E11D48]" />
              <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#EA580C]" />
              <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#FACC15]" />
            </span>
            <span className="text-[clamp(1rem,2.4vw,1.9rem)] font-extrabold text-[#FEF08A] tracking-wide whitespace-nowrap">
              หูกวางเกมส์
            </span>
            <span className="flex items-center gap-1 sm:gap-1.5">
              <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#06c755]" />
              <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#0284C7]" />
              <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#7C3AED]" />
            </span>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="w-full h-full object-cover block"
          style={{ imageRendering: 'pixelated' }}
          aria-label="อนิเมชันขบวนพาเหรดและกองเชียร์กีฬาสี หูกวางเกมส์ ระหว่างรอสุ่มรายชื่อ"
        />
      </div>

      {/* Crisp Status Footer Bar */}
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 xl:py-5 bg-white flex flex-col items-center justify-center gap-1 text-center">
        <p className="text-[clamp(1rem,2.1vw,1.8rem)] font-extrabold text-[#161616]">
          รอการสุ่มรายชื่อจากเครื่องลูก... ({pendingCount}/{expectedStationsCount} สถานี)
        </p>
        <p className="text-xs sm:text-sm xl:text-base font-semibold text-[#555555]">
          เมื่อเครื่องลูกทั้ง {expectedStationsCount} สถานีกดสุ่มครบ ระบบจะประกาศผลทีละชั้น ชั้นละ 20 วินาที
        </p>
      </div>
    </div>
  );
}
