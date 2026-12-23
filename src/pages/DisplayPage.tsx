import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  AudioLines,
  CheckCircle2,
  ChevronRight,
  Clock,
  LayoutGrid,
  Loader2,
  Maximize2,
  Megaphone,
  Minimize2,
  Play,
  Radio,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  DEFAULT_STATIONS,
  REALTIME_BROADCAST_CHANNEL,
  WINNER_MODAL_DURATION_MS,
} from '../constants/stations';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  playSpinStartSound,
  playTickSound,
  playWinnerFanfare,
  speakThaiWinner,
  stopThaiSpeech,
  unlockAudio,
} from '../lib/audio';
import type {
  Announcement,
  SpinBroadcastPayload,
  Station,
  Student,
} from '../types/database';
import { SupabaseWarningBanner } from '../components/SupabaseWarningBanner';
import { PixelParadeStage } from '../components/PixelParadeStage';

const TOTAL_SECONDS = Math.ceil(WINNER_MODAL_DURATION_MS / 1000);

export function DisplayPage() {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [stations, setStations] = useState<Station[]>(DEFAULT_STATIONS);
  const [students, setStudents] = useState<Student[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  // Controls
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [waitForAllStations, setWaitForAllStations] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  // Live station spinning + slot shuffle
  const [spinningStations, setSpinningStations] = useState<Record<number, boolean>>({});
  const [broadcastSamples, setBroadcastSamples] = useState<Record<number, string[]>>({});
  const [shuffleTick, setShuffleTick] = useState(0);

  // Featured station index when revealing (0 = อ.1-3)
  const [, setFeaturedIndex] = useState(0);

  // Batch-reveal round states
  const [pendingRound, setPendingRound] = useState<Record<number, Announcement>>({});
  const [queue, setQueue] = useState<Announcement[]>([]);
  const [activeWinner, setActiveWinner] = useState<Announcement | null>(null);
  const [roundWinners, setRoundWinners] = useState<Announcement[]>([]);
  const [showSummary, setShowSummary] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [isDrumrolling, setIsDrumrolling] = useState(false);
  const [drumrollName, setDrumrollName] = useState('');

  const seenAnnouncementIds = useRef<Set<number>>(new Set());
  const spinTimeoutsRef = useRef<Record<number, number>>({});
  const pendingRoundRef = useRef<Record<number, Announcement>>({});
  const studentsRef = useRef<Student[]>([]);
  const sfxEnabledRef = useRef(sfxEnabled);
  const waitForAllRef = useRef(waitForAllStations);

  useEffect(() => {
    studentsRef.current = students;
  }, [students]);

  useEffect(() => {
    sfxEnabledRef.current = sfxEnabled;
  }, [sfxEnabled]);

  useEffect(() => {
    waitForAllRef.current = waitForAllStations;
  }, [waitForAllStations]);

  // Global fast ticker for live Slot Shuffle whenever any station is spinning
  const anySpinning = Object.values(spinningStations).some(Boolean);
  useEffect(() => {
    if (!anySpinning) return;
    const id = window.setInterval(() => {
      setShuffleTick((t) => t + 1);
    }, 75);
    return () => window.clearInterval(id);
  }, [anySpinning]);

  const fetchInitialData = useCallback(async () => {
    if (!isSupabaseConfigured) return;

    const [stationsRes, studentsRes, announcementsRes] = await Promise.all([
      supabase.from('stations').select('*').order('id', { ascending: true }),
      supabase.from('students').select('*').order('id', { ascending: true }),
      supabase
        .from('announcements')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (stationsRes.data && stationsRes.data.length > 0) {
      setStations(stationsRes.data as Station[]);
    }
    if (studentsRes.data) {
      setStudents(studentsRes.data as Student[]);
    }
    if (announcementsRes.data) {
      const rows = announcementsRes.data as Announcement[];
      setAnnouncements(rows);
      rows.forEach((a) => seenAnnouncementIds.current.add(a.id));
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Advance queue -> activeWinner (station by station)
  useEffect(() => {
    if (!activeWinner && !showSummary && queue.length > 0) {
      const [next, ...rest] = queue;
      setActiveWinner(next);
      setQueue(rest);
      setRoundWinners((prev) =>
        prev.some((a) => a.id === next.id) ? prev : [...prev, next]
      );
      setAnnouncements((prev) =>
        prev.some((a) => a.id === next.id) ? prev : [next, ...prev]
      );
      const idx = stations.findIndex((s) => s.id === next.station_id);
      if (idx !== -1) setFeaturedIndex(idx);
    }
  }, [activeWinner, showSummary, queue, stations]);

  const handleNextWinner = useCallback(() => {
    stopThaiSpeech();
    setActiveWinner(null);
    if (queue.length === 0) {
      setShowSummary(true);
    }
  }, [queue.length]);

  const handleJumpToSummary = useCallback(() => {
    stopThaiSpeech();
    if (queue.length > 0) {
      setRoundWinners((prev) => {
        const existingIds = new Set(prev.map((a) => a.id));
        const additions = queue.filter((q) => !existingIds.has(q.id));
        return [...prev, ...additions];
      });
      setAnnouncements((prev) => {
        const existingIds = new Set(prev.map((a) => a.id));
        const additions = queue.filter((q) => !existingIds.has(q.id));
        return [...additions.reverse(), ...prev];
      });
      setQueue([]);
    }
    setActiveWinner(null);
    setShowSummary(true);
  }, [queue]);

  const handleCloseSummary = useCallback(() => {
    stopThaiSpeech();
    setShowSummary(false);
    setActiveWinner(null);
    setQueue([]);
    setRoundWinners([]);
    setFeaturedIndex(0);
  }, []);

  const triggerRevealNow = useCallback(() => {
    const current = pendingRoundRef.current;
    const items = Object.values(current).sort((a, b) => a.station_id - b.station_id);
    if (items.length === 0) return;

    pendingRoundRef.current = {};
    setPendingRound({});
    setShowSummary(false);
    setRoundWinners([]);
    setQueue((prev) => {
      const existingIds = new Set(prev.map((q) => q.id));
      const uniqueNew = items.filter((item) => !existingIds.has(item.id));
      return [...prev, ...uniqueNew];
    });
  }, []);

  // Phase A: 2.8-second Drumroll Name Shuffle before revealing activeWinner
  useEffect(() => {
    if (!activeWinner || showSummary) {
      setIsDrumrolling(false);
      return;
    }

    const stationPool = studentsRef.current
      .filter((s) => s.station_id === activeWinner.station_id)
      .map((s) => s.full_name);

    const decoyPool = stationPool.filter((n) => n !== activeWinner.student_name);
    const pool =
      decoyPool.length > 0
        ? decoyPool
        : stationPool.length > 0
        ? stationPool
        : [activeWinner.student_name];

    setIsDrumrolling(true);
    setSecondsLeft(TOTAL_SECONDS);

    // 26 steps: starts fast (50ms) and smoothly slows down to 280ms (~2.8s total)
    const stepDelays = [
      50, 50, 55, 55, 60, 60, 65, 70, 75, 80,
      85, 95, 105, 115, 125, 140, 155, 175, 195, 220, 250, 280,
    ];

    let stepIdx = 0;
    let lastPicked = '';
    let timerId: number | undefined;
    let cancelled = false;

    const runNextTick = () => {
      if (cancelled) return;

      if (stepIdx >= stepDelays.length) {
        setIsDrumrolling(false);
        return;
      }

      let pick = pool[Math.floor(Math.random() * pool.length)];
      if (pool.length > 1 && pick === lastPicked) {
        pick = pool[(pool.indexOf(pick) + 1) % pool.length];
      }
      lastPicked = pick;
      setDrumrollName(pick);

      if (sfxEnabledRef.current) {
        playTickSound(0.14);
      }

      const delay = stepDelays[stepIdx];
      stepIdx += 1;
      timerId = window.setTimeout(runNextTick, delay);
    };

    runNextTick();

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [activeWinner, showSummary]);

  // Phase B: 20-second spotlight timer + Confetti + Fanfare + Thai TTS (starts right after drumroll)
  useEffect(() => {
    if (!activeWinner || showSummary || isDrumrolling) return;

    setSecondsLeft(TOTAL_SECONDS);

    if (sfxEnabled) {
      playWinnerFanfare();
    }

    let speechTimer: number | undefined;
    if (ttsEnabled) {
      speechTimer = window.setTimeout(() => {
        speakThaiWinner(activeWinner.student_name, activeWinner.station_name);
      }, 320);
    }

    const palette = [
      activeWinner.color_hex,
      '#5b2eff',
      '#06c755',
      '#FACC15',
      '#FB7185',
      '#161616',
    ];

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
      origin: { x: 0.72, y: 0.78 },
      colors: palette,
      zIndex: 100,
    });

    const secondBurst = window.setTimeout(() => {
      confetti({
        particleCount: 35,
        angle: 65,
        spread: 50,
        startVelocity: 44,
        origin: { x: 0.06, y: 0.65 },
        colors: palette,
        zIndex: 100,
      });
      confetti({
        particleCount: 35,
        angle: 115,
        spread: 50,
        startVelocity: 44,
        origin: { x: 0.68, y: 0.65 },
        colors: palette,
        zIndex: 100,
      });
    }, 450);

    const countdownInterval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const nextTimer = window.setTimeout(() => {
      handleNextWinner();
    }, WINNER_MODAL_DURATION_MS);

    return () => {
      if (speechTimer) window.clearTimeout(speechTimer);
      window.clearTimeout(secondBurst);
      window.clearInterval(countdownInterval);
      window.clearTimeout(nextTimer);
    };
  }, [activeWinner, showSummary, isDrumrolling, sfxEnabled, ttsEnabled, handleNextWinner]);

  // Grand Summary celebration confetti
  useEffect(() => {
    if (!showSummary) return;
    if (sfxEnabled) {
      playWinnerFanfare();
    }
    confetti({
      particleCount: 95,
      spread: 95,
      startVelocity: 52,
      origin: { x: 0.5, y: 0.65 },
      colors: ['#E11D48', '#EA580C', '#D97706', '#059669', '#0284C7', '#5b2eff', '#06c755'],
      zIndex: 100,
    });
  }, [showSummary, sfxEnabled]);

  // Realtime subscriptions
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const broadcastChannel = supabase
      .channel(REALTIME_BROADCAST_CHANNEL)
      .on('broadcast', { event: 'station_spinning' }, ({ payload }) => {
        const data = payload as SpinBroadcastPayload;
        if (!data?.station_id) return;
        const sid = Number(data.station_id);

        setSpinningStations((prev) => ({ ...prev, [sid]: true }));
        if (data.sample_names && data.sample_names.length > 0) {
          setBroadcastSamples((prev) => ({ ...prev, [sid]: data.sample_names! }));
        }
        if (sfxEnabledRef.current) {
          playSpinStartSound();
        }

        if (spinTimeoutsRef.current[sid]) {
          window.clearTimeout(spinTimeoutsRef.current[sid]);
        }
        spinTimeoutsRef.current[sid] = window.setTimeout(() => {
          setSpinningStations((prev) => ({ ...prev, [sid]: false }));
        }, 8000);
      })
      .on('broadcast', { event: 'station_stopped' }, ({ payload }) => {
        const data = payload as SpinBroadcastPayload;
        if (!data?.station_id) return;
        const sid = Number(data.station_id);

        if (spinTimeoutsRef.current[sid]) {
          window.clearTimeout(spinTimeoutsRef.current[sid]);
        }
        setSpinningStations((prev) => ({ ...prev, [sid]: false }));
      })
      .on('broadcast', { event: 'data_reset' }, () => {
        pendingRoundRef.current = {};
        setPendingRound({});
        setQueue([]);
        setActiveWinner(null);
        setRoundWinners([]);
        setShowSummary(false);
        setFeaturedIndex(0);
        stopThaiSpeech();
        fetchInitialData();
      })
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED');
      });

    const dbChannel = supabase
      .channel('display-db-changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'announcements' },
        (payload) => {
          const newAnnouncement = payload.new as Announcement;
          if (!newAnnouncement || seenAnnouncementIds.current.has(newAnnouncement.id)) {
            return;
          }
          seenAnnouncementIds.current.add(newAnnouncement.id);
          setSpinningStations((prev) => ({ ...prev, [newAnnouncement.station_id]: false }));

          if (waitForAllRef.current) {
            const nextPending = {
              ...pendingRoundRef.current,
              [newAnnouncement.station_id]: newAnnouncement,
            };
            pendingRoundRef.current = nextPending;
            setPendingRound(nextPending);
          } else {
            setShowSummary(false);
            setQueue((prev) =>
              prev.some((q) => q.id === newAnnouncement.id)
                ? prev
                : [...prev, newAnnouncement]
            );
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'announcements' },
        () => {
          fetchInitialData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'students' },
        () => {
          supabase
            .from('students')
            .select('*')
            .order('id', { ascending: true })
            .then(({ data }) => {
              if (data) setStudents(data as Student[]);
            });
        }
      )
      .subscribe();

    return () => {
      Object.values(spinTimeoutsRef.current).forEach((t) => window.clearTimeout(t));
      supabase.removeChannel(broadcastChannel);
      supabase.removeChannel(dbChannel);
    };
  }, [fetchInitialData]);

  // Derived stats per station
  const stationStats = useMemo(() => {
    const map: Record<
      number,
      {
        remainingCount: number;
        totalCount: number;
        unpickedNames: string[];
        recentWinners: Announcement[];
      }
    > = {};

    stations.forEach((s) => {
      map[s.id] = {
        remainingCount: 0,
        totalCount: 0,
        unpickedNames: [],
        recentWinners: [],
      };
    });

    students.forEach((st) => {
      const entry = map[st.station_id];
      if (!entry) return;
      entry.totalCount += 1;
      if (!st.is_picked) {
        entry.remainingCount += 1;
        entry.unpickedNames.push(st.full_name);
      }
    });

    announcements.forEach((ann) => {
      const entry = map[ann.station_id];
      if (!entry) return;
      entry.recentWinners.push(ann);
    });

    return map;
  }, [stations, students, announcements]);

  const expectedStationsCount = useMemo(() => {
    const activeCount = stations.filter(
      (s) => (stationStats[s.id]?.remainingCount ?? 0) > 0 || Boolean(pendingRound[s.id])
    ).length;
    return activeCount > 0 ? activeCount : stations.length;
  }, [stations, stationStats, pendingRound]);

  const pendingCount = Object.keys(pendingRound).length;

  // Auto-start announcing Station 1 -> Station 7 (20s each) once all active stations finish spinning
  useEffect(() => {
    if (!waitForAllStations) return;
    if (pendingCount === 0 || anySpinning) return;
    if (pendingCount < expectedStationsCount) return;

    const timer = window.setTimeout(() => {
      triggerRevealNow();
    }, 900);

    return () => window.clearTimeout(timer);
  }, [
    waitForAllStations,
    pendingCount,
    expectedStationsCount,
    anySpinning,
    triggerRevealNow,
  ]);

  const handleStartDisplay = async () => {
    await unlockAudio();
    setIsUnlocked(true);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
  };

  const toggleTts = () => {
    setTtsEnabled((prev) => {
      if (prev) stopThaiSpeech();
      return !prev;
    });
  };

  const toggleWaitMode = () => {
    setWaitForAllStations((prev) => {
      if (prev && pendingCount > 0) {
        triggerRevealNow();
      }
      return !prev;
    });
  };

  const getShuffleName = (stationId: number) => {
    const pool = broadcastSamples[stationId]?.length
      ? broadcastSamples[stationId]
      : stationStats[stationId]?.unpickedNames || [];
    if (pool.length === 0) return 'กำลังสุ่มรายชื่อ...';
    return pool[shuffleTick % pool.length];
  };

  // Current main-stage station (activeWinner's station during reveal)
  const isRevealing = Boolean(activeWinner) && !showSummary;
  const mainStation = isRevealing
    ? stations.find((s) => s.id === activeWinner!.station_id) || stations[0]
    : stations[0];

  // Right sidebar shows ALL 7 stations when idle / summary so อนุบาล 1 - 3 waits with the rest
  const sidebarIdleStations = stations;

  // Summary items (either current round winners, or latest winner of each station if opened manually)
  const summaryList = useMemo(() => {
    if (roundWinners.length > 0) {
      return [...roundWinners].sort((a, b) => a.station_id - b.station_id);
    }
    const latestPerStation: Announcement[] = [];
    stations.forEach((s) => {
      const latest = stationStats[s.id]?.recentWinners[0];
      if (latest) latestPerStation.push(latest);
    });
    return latestPerStation;
  }, [roundWinners, stations, stationStats]);

  const totalInRevealRound = roundWinners.length + queue.length;
  const currentRevealStep = roundWinners.length;

  return (
    <div className="min-h-[100dvh] nb-bg-canvas flex flex-col">
      <SupabaseWarningBanner />

      {/* Audio Unlock Overlay */}
      {!isUnlocked && (
        <div className="fixed inset-0 z-50 bg-[#161616]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="nb-card-modal w-full max-w-lg overflow-hidden">
            <div className="p-8 text-center">
              <div className="w-20 h-20 rounded-[20px] bg-[#5b2eff] border-2 border-[#161616] shadow-[4px_4px_0_#161616] text-white flex items-center justify-center mx-auto mb-6">
                <Trophy className="w-10 h-10" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#161616] mb-3">
                หน้าจอประกาศผลหลัก (7 สถานี)
              </h1>
              <p className="text-[#555555] text-sm sm:text-base leading-relaxed mb-8">
                กดปุ่มด้านล่างเพื่อเชื่อมต่อสัญญาณเรียลไทม์จากเครื่องลูกทั้ง 7 สถานี
                และปลดล็อกเสียงเอฟเฟกต์พร้อมเสียงอ่านชื่อผู้โชคดีภาษาไทย
              </p>
              <button
                type="button"
                onClick={handleStartDisplay}
                className="nb-btn nb-btn-primary w-full px-6 py-4 text-lg"
              >
                <Play className="w-6 h-6 fill-current" />
                <span>เริ่มเชื่อมต่อจอประกาศผล</span>
              </button>
              <div className="mt-6 flex items-center justify-center gap-4 text-sm font-bold text-[#555555]">
                <Link
                  to="/admin"
                  className="hover:text-[#5b2eff] underline underline-offset-4"
                >
                  ไปหน้าจัดการระบบ
                </Link>
                <span>•</span>
                <Link
                  to="/station/1"
                  className="hover:text-[#5b2eff] underline underline-offset-4"
                >
                  ทดสอบเครื่องลูกสถานี 1
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Header Bar */}
      <header className="bg-white border-b-2 border-[#161616] sticky top-0 z-30">
        <div className="max-w-[1800px] mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          {/* Left: Title & Live Status */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-[12px] sm:rounded-[14px] bg-[#5b2eff] border-2 border-[#161616] shadow-[3px_3px_0_#161616] text-white flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-extrabold text-[#161616] leading-tight truncate">
                บอร์ดประกาศผลสุ่มรายชื่อนักเรียน
              </h1>
              <div className="flex items-center gap-2 text-[11px] sm:text-xs font-bold mt-0.5">
                {realtimeConnected ? (
                  <span className="inline-flex items-center gap-1 text-[#06c755]">
                    <Wifi className="w-3.5 h-3.5" />
                    เชื่อมต่อเรียลไทม์ 7 สถานีแล้ว
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#555555]">
                    <WifiOff className="w-3.5 h-3.5" />
                    {isSupabaseConfigured
                      ? 'กำลังเชื่อมต่อ...'
                      : 'โหมดออฟไลน์ (ยังไม่ตั้งค่า Supabase)'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={toggleWaitMode}
              className={`nb-btn px-3.5 py-2 text-sm ${
                waitForAllStations
                  ? 'bg-[#FEF08A] text-[#161616]'
                  : 'nb-btn-surface text-[#555555]'
              }`}
              title="รอให้เครื่องลูกทุกสถานีกดสุ่มครบก่อน แล้วค่อยประกาศทีละสถานี (สถานีละ 20 วินาที)"
            >
              <Clock className="w-4 h-4" />
              <span>
                {waitForAllStations
                  ? `รอครบทุกสถานี (${pendingCount}/${expectedStationsCount})`
                  : `ประกาศทันที`}
              </span>
            </button>

            {waitForAllStations && pendingCount > 0 && !isRevealing && (
              <button
                type="button"
                onClick={triggerRevealNow}
                className="nb-btn nb-btn-primary px-3.5 py-2 text-sm"
              >
                <Megaphone className="w-4 h-4" />
                <span>ประกาศผลเลย ({pendingCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSfxEnabled((v) => !v)}
              className={`nb-btn px-3.5 py-2 text-sm ${
                sfxEnabled ? 'nb-btn-success' : 'nb-btn-surface text-[#555555]'
              }`}
              title="เปิด/ปิด เสียงเอฟเฟกต์"
            >
              {sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline">เสียงเอฟเฟกต์</span>
            </button>

            <button
              type="button"
              onClick={toggleTts}
              className={`nb-btn px-3.5 py-2 text-sm ${
                ttsEnabled ? 'nb-btn-primary' : 'nb-btn-surface text-[#555555]'
              }`}
              title="เปิด/ปิด เสียงอ่านชื่อภาษาไทย"
            >
              <AudioLines className="w-4 h-4" />
              <span className="hidden sm:inline">เสียงอ่านชื่อ</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="nb-btn nb-btn-dark px-3.5 py-2 text-sm"
              title="สลับโหมดเต็มจอ"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
              <span className="hidden md:inline">
                {isFullscreen ? 'ออกเต็มจอ' : 'เต็มจอ'}
              </span>
            </button>

            <Link
              to="/admin"
              className="nb-btn nb-btn-surface p-2"
              title="หน้าจัดการระบบ"
              aria-label="หน้าจัดการระบบ"
            >
              <Settings className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* ====================================================================
          MAIN CONTENT: SPLIT-SCREEN SPOTLIGHT SHOWCASE (Left Big Stage + Right Lime Sidebar)
      ==================================================================== */}
      <main className="flex-1 max-w-[1800px] w-full mx-auto px-2.5 sm:px-5 lg:px-6 py-3 sm:py-4 lg:py-5 flex">
        <div className="w-full flex-1 bg-white rounded-[18px] sm:rounded-[24px] border-[3px] border-[#161616] shadow-[5px_5px_0_#161616] sm:shadow-[7px_7px_0_#161616] overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:min-h-[calc(100dvh-108px)]">
          {/* LEFT STAGE (8/12): BIG FEATURED STATION OR SUMMARY LIST */}
          <section className="lg:col-span-8 xl:col-span-9 flex flex-col justify-between p-3.5 sm:p-6 lg:p-7 xl:p-9 bg-white border-b-[3px] lg:border-b-0 lg:border-r-[3px] border-[#161616]">
            {/* Top Row of Left Stage */}
            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-3.5 sm:mb-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base sm:text-xl xl:text-2xl font-extrabold text-[#161616]">
                  {showSummary
                    ? 'สรุปรายชื่อผู้โชคดีทั้งหมด'
                    : isRevealing
                    ? 'กำลังประกาศผล'
                    : 'ขบวนกีฬาสีรอสุ่มรายชื่อ (7 สถานี)'}
                </span>

                {showSummary ? (
                  <span className="nb-pill bg-[#D9F99D] text-[#161616] px-3 py-0.5 sm:py-1 text-xs sm:text-sm">
                    ครบ {summaryList.length} สถานี
                  </span>
                ) : isRevealing ? (
                  <>
                    <span className="nb-pill bg-[#f7f7f2] text-[#161616] px-3 py-0.5 sm:py-1 text-xs sm:text-sm">
                      สถานีที่ {currentRevealStep} / {totalInRevealRound}
                    </span>
                    <span className="nb-pill bg-[#FEF08A] text-[#161616] px-3 py-0.5 sm:py-1 text-xs sm:text-sm">
                      <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      {isDrumrolling
                        ? 'กำลังลุ้นรายชื่อ...'
                        : queue.length > 0
                        ? `สถานีถัดไปใน ${secondsLeft} วิ`
                        : `สรุปรวมใน ${secondsLeft} วิ`}
                    </span>
                  </>
                ) : (
                  <span className="nb-pill bg-[#FEF08A] text-[#161616] px-3 py-0.5 sm:py-1 text-xs sm:text-sm">
                    <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    สุ่มแล้ว {pendingCount} / {expectedStationsCount} สถานี
                  </span>
                )}
              </div>

              {/* Top-Right Stage Controls */}
              {showSummary ? (
                <button
                  type="button"
                  onClick={handleCloseSummary}
                  className="nb-btn nb-btn-primary px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm"
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span>เริ่มรอบถัดไป</span>
                </button>
              ) : isRevealing ? (
                <button
                  type="button"
                  onClick={handleNextWinner}
                  className="nb-btn px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm text-white"
                  style={{ backgroundColor: mainStation.color_hex }}
                >
                  <span>{queue.length > 0 ? 'สถานีถัดไป' : 'ดูสรุปรวมทั้งหมด'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : pendingCount > 0 ? (
                <button
                  type="button"
                  onClick={triggerRevealNow}
                  className="nb-btn nb-btn-primary px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm"
                >
                  <Megaphone className="w-4 h-4" />
                  <span>เริ่มประกาศผลเลย ({pendingCount})</span>
                </button>
              ) : null}
            </div>

            {/* BIG HERO CARD: Summary List OR Revealing Station OR 8-bit Pixel Parade Idle Stage */}
            {showSummary ? (
              <div
                key="summary-card"
                className="animate-stage-slide-up flex-1 flex flex-col rounded-[18px] sm:rounded-[22px] border-[3px] border-[#161616] shadow-[5px_5px_0_#161616] sm:shadow-[6px_6px_0_#161616] overflow-hidden bg-white"
              >
                {/* Upper Purple Banner for Summary */}
                <div className="px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-center gap-3 sm:gap-4 bg-[#5b2eff] border-b-[3px] border-[#161616]">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 xl:w-14 xl:h-14 rounded-full bg-white border-[3px] border-[#161616] shadow-[3px_3px_0_#161616] flex items-center justify-center shrink-0">
                    <Trophy className="w-5 h-5 sm:w-6 sm:h-6 xl:w-7 xl:h-7 text-[#5b2eff]" strokeWidth={2.3} />
                  </div>
                  <div className="inline-flex items-center gap-2 px-4 sm:px-6 py-1 sm:py-1.5 rounded-full bg-white border-[3px] border-[#161616] shadow-[3px_3px_0_#161616] sm:shadow-[4px_4px_0_#161616] text-base sm:text-xl xl:text-2xl font-extrabold text-[#161616]">
                    <span>สรุปรายชื่อผู้โชคดีทั้งหมด</span>
                  </div>
                </div>

                {/* Lower White Area: Clean Responsive Line-by-Line List */}
                <div className="flex-1 px-4 sm:px-8 xl:px-10 py-3.5 sm:py-5 flex flex-col justify-center bg-white overflow-y-auto">
                  {summaryList.length === 0 ? (
                    <p className="text-center text-base sm:text-lg font-bold text-[#555555]">
                      ยังไม่มีรายชื่อผู้โชคดีที่ประกาศในรอบนี้
                    </p>
                  ) : (
                    <ul className="divide-y-2 divide-[#161616]/12 w-full max-w-4xl mx-auto">
                      {summaryList.map((item) => (
                        <li
                          key={item.id}
                          className="py-2 sm:py-2.5 xl:py-3.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 xl:gap-5"
                        >
                          <span
                            className="shrink-0 w-fit sm:w-[190px] xl:w-[230px] inline-flex items-center justify-center px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-full border-2 border-[#161616] shadow-[2px_2px_0_#161616] text-xs sm:text-sm xl:text-base font-extrabold text-white"
                            style={{ backgroundColor: item.color_hex }}
                          >
                            {item.station_name}
                          </span>
                          <span className="text-lg sm:text-xl lg:text-2xl xl:text-3xl font-extrabold text-[#161616] leading-snug break-words">
                            {item.student_name}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : isRevealing ? (
              <div
                key={`reveal-${activeWinner!.id}`}
                className="animate-stage-slide-up flex-1 flex flex-col rounded-[18px] sm:rounded-[22px] border-[3px] border-[#161616] shadow-[5px_5px_0_#161616] sm:shadow-[6px_6px_0_#161616] overflow-hidden bg-white min-h-[340px] sm:min-h-[420px]"
              >
                {/* Upper Colored Showcase Banner (Fluid Responsive) */}
                <div
                  className="px-4 sm:px-6 py-5 sm:py-8 xl:py-10 flex flex-col items-center justify-center text-center border-b-[3px] border-[#161616]"
                  style={{ backgroundColor: mainStation.color_hex }}
                >
                  <div className="flex items-center justify-center mb-3 sm:mb-4 xl:mb-5">
                    <div className="w-16 h-16 sm:w-22 sm:h-22 lg:w-24 lg:h-24 xl:w-28 xl:h-28 rounded-full bg-white border-[3px] border-[#161616] shadow-[4px_4px_0_#161616] sm:shadow-[5px_5px_0_#161616] flex items-center justify-center">
                      <Trophy
                        className="w-8 h-8 sm:w-11 sm:h-11 xl:w-14 xl:h-14"
                        style={{ color: mainStation.color_hex }}
                        strokeWidth={2.2}
                      />
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-2 px-5 sm:px-7 py-1.5 sm:py-2 rounded-full bg-white border-[3px] border-[#161616] shadow-[3px_3px_0_#161616] sm:shadow-[4px_4px_0_#161616] text-[clamp(1.1rem,2.4vw,2rem)] font-extrabold text-[#161616]">
                    <span>{mainStation.name}</span>
                  </div>
                </div>

                {/* Lower White Content Area (Drumroll Shuffle -> Winner Reveal) */}
                <div className="flex-1 px-4 sm:px-8 lg:px-10 py-6 sm:py-8 xl:py-10 flex flex-col items-center justify-center text-center bg-white">
                  {isDrumrolling ? (
                    <div className="w-full max-w-3xl flex flex-col items-center gap-4">
                      <span
                        className="nb-pill bg-[#FEF08A] text-[#161616] px-4 py-1 text-sm sm:text-base"
                      >
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>กำลังลุ้นผู้โชคดี...</span>
                      </span>
                      <div
                        key={drumrollName}
                        className="animate-slot-flicker w-full px-5 sm:px-8 py-4 sm:py-6 rounded-[18px] border-[3px] border-[#161616] shadow-[5px_5px_0_#161616] text-[clamp(1.6rem,4vw,3.6rem)] font-extrabold text-[#161616] truncate"
                        style={{ backgroundColor: mainStation.light_hex }}
                      >
                        {drumrollName || 'กำลังสุ่มรายชื่อ...'}
                      </div>
                    </div>
                  ) : (
                    <div key={`winner-${activeWinner!.id}`} className="animate-spring-bounce w-full flex flex-col items-center">
                      <p className="text-[clamp(0.95rem,1.7vw,1.5rem)] font-bold text-[#555555] mb-2 sm:mb-3">
                        ขอแสดงความยินดีกับผู้โชคดี
                      </p>
                      <h2 className="text-[clamp(1.85rem,4.6vw,4.75rem)] font-extrabold text-[#161616] tracking-tight leading-[1.15] break-words max-w-full">
                        {activeWinner!.student_name}
                      </h2>
                    </div>
                  )}
                </div>

                {/* 20s Progress Bar (starts shrinking right after drumroll reveals the winner) */}
                <div className="h-3.5 sm:h-4 w-full bg-[#f7f7f2] border-t-2 border-[#161616] overflow-hidden">
                  {isDrumrolling ? (
                    <div
                      className="h-full w-full opacity-40"
                      style={{ backgroundColor: mainStation.color_hex }}
                    />
                  ) : (
                    <div
                      key={`bar-${activeWinner!.id}`}
                      className="h-full w-full origin-left"
                      style={{
                        backgroundColor: mainStation.color_hex,
                        animation: `progress-shrink ${WINNER_MODAL_DURATION_MS}ms linear forwards`,
                      }}
                    />
                  )}
                </div>
              </div>
            ) : (
              <PixelParadeStage
                expectedStationsCount={expectedStationsCount}
                pendingCount={pendingCount}
              />
            )}

            {/* Bottom Pagination Dots (7 stations) */}
            <div className="mt-3.5 sm:mt-5 flex items-center justify-center gap-2 sm:gap-2.5">
              {stations.map((s) => {
                const isCurrent = isRevealing && s.id === mainStation.id;
                const isDone = showSummary
                  ? summaryList.some((w) => w.station_id === s.id)
                  : isRevealing
                  ? roundWinners.some((w) => w.station_id === s.id && w.id !== activeWinner?.id)
                  : Boolean(pendingRound[s.id]);
                return (
                  <span
                    key={s.id}
                    title={s.name}
                    className={`h-3 sm:h-3.5 rounded-full border-2 border-[#161616] transition-all duration-300 ${
                      isCurrent
                        ? 'w-8 sm:w-10 bg-[#161616]'
                        : isDone
                        ? 'w-3 sm:w-3.5 bg-[#06c755]'
                        : 'w-3 sm:w-3.5 bg-white'
                    }`}
                  />
                );
              })}
            </div>
          </section>

          {/* RIGHT SIDEBAR (4/12): LIME NEO-BRUTALIST QUEUE STACK */}
          <aside className="lg:col-span-4 xl:col-span-3 flex flex-col justify-between p-4 sm:p-5 xl:p-6 bg-[#D9F99D]">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base sm:text-lg font-extrabold text-[#161616]">
                  {isRevealing ? `คิวประกาศถัดไป (${queue.length})` : 'สถานีทั้งหมด (7 ชั้น)'}
                </h3>
                <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-white border-2 border-[#161616]">
                  {isRevealing ? 'ชั้นละ 20 วิ' : `สุ่มแล้ว ${pendingCount}/${expectedStationsCount}`}
                </span>
              </div>

              {/* Queue Cards Stack (2-col on tablet sm-md, 1-col on phone & desktop sidebar) */}
              {isRevealing ? (
                queue.length === 0 ? (
                  <div
                    key="revealing-last"
                    className="bg-white rounded-[16px] border-2 border-[#161616] shadow-[4px_4px_0_#161616] p-4 sm:p-5 text-center flex flex-col items-center gap-2.5 my-1"
                  >
                    <div className="w-11 h-11 rounded-[12px] bg-[#5b2eff] border-2 border-[#161616] text-white flex items-center justify-center">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <p className="text-base font-extrabold text-[#161616]">
                      สถานีสุดท้ายแล้ว!
                    </p>
                    <p className="text-xs font-semibold text-[#555555]">
                      หมดเวลาแล้วจะแสดงสรุปรายชื่อรวมทั้งหมดบนจอใหญ่
                    </p>
                  </div>
                ) : (
                  <div
                    key="revealing-queue"
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 sm:gap-3"
                  >
                    {queue.map((item, idx) => (
                      <div
                        key={`q-${item.id}`}
                        className={`rounded-[14px] sm:rounded-[16px] border-2 border-[#161616] shadow-[3px_3px_0_#161616] sm:shadow-[4px_4px_0_#161616] px-3.5 py-3 flex items-center justify-between gap-2 ${
                          idx === 0 ? 'bg-white' : 'bg-white/85'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="shrink-0 px-2.5 py-0.5 rounded-full border-2 border-[#161616] text-xs font-extrabold text-white"
                            style={{ backgroundColor: item.color_hex }}
                          >
                            {stations.find((s) => s.id === item.station_id)?.short_name ||
                              `#${item.station_id}`}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-[#161616] truncate">
                              {item.station_name}
                            </p>
                            <p className="text-xs font-semibold text-[#555555] truncate">
                              {idx === 0 ? 'กำลังจะเลื่อนขึ้นจอใหญ่ถัดไป' : 'รอประกาศผล...'}
                            </p>
                          </div>
                        </div>
                        <Clock className="w-4 h-4 text-[#555555] shrink-0" />
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div
                  key="idle-stations"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2"
                >
                  {sidebarIdleStations.map((s) => {
                    const stat = stationStats[s.id];
                    const spinning = Boolean(spinningStations[s.id]);
                    const pending = Boolean(pendingRound[s.id]);

                    return (
                      <div
                        key={s.id}
                        className="w-full text-left bg-white rounded-[14px] border-2 border-[#161616] shadow-[3px_3px_0_#161616] px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="shrink-0 px-2.5 py-0.5 rounded-[8px] border-2 border-[#161616] text-xs font-extrabold text-white"
                            style={{ backgroundColor: s.color_hex }}
                          >
                            {s.short_name}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-[#161616] truncate">
                              {s.name}
                            </p>
                            {spinning ? (
                              <p
                                className="text-xs font-extrabold truncate"
                                style={{ color: s.color_hex }}
                              >
                                {getShuffleName(s.id)}
                              </p>
                            ) : (
                              <p className="text-xs font-semibold text-[#555555] truncate">
                                {pending
                                  ? 'สุ่มเสร็จแล้ว — รอประกาศ'
                                  : stat?.recentWinners[0]
                                  ? `ล่าสุด: ${stat.recentWinners[0].student_name}`
                                  : `เหลือ ${stat?.remainingCount ?? 0}/${stat?.totalCount ?? 0} คน`}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {spinning ? (
                            <Loader2
                              className="w-5 h-5 animate-spin"
                              style={{ color: s.color_hex }}
                            />
                          ) : pending ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#06c755] text-white border border-[#161616] text-[11px] font-extrabold">
                              <CheckCircle2 className="w-3 h-3" />
                              พร้อม
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-[#555555]">
                              {stat?.remainingCount ?? 0}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom Action Button in Lime Sidebar */}
            <div className="pt-4 mt-4 border-t-2 border-[#161616] flex flex-col gap-2.5">
              {showSummary ? (
                <button
                  type="button"
                  onClick={handleCloseSummary}
                  className="nb-btn nb-btn-primary w-full py-3 px-4 text-sm justify-between"
                >
                  <span>เริ่มรอบถัดไป</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : isRevealing ? (
                <button
                  type="button"
                  onClick={handleJumpToSummary}
                  className="nb-btn nb-btn-surface w-full py-3 px-4 text-sm justify-between"
                >
                  <span>ดูรายชื่อรวมทั้งหมด</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : pendingCount > 0 ? (
                <button
                  type="button"
                  onClick={triggerRevealNow}
                  className="nb-btn nb-btn-primary w-full py-3 px-4 text-sm justify-between"
                >
                  <span>เริ่มประกาศผลเลย ({pendingCount})</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSummary(true)}
                  disabled={summaryList.length === 0}
                  className="nb-btn nb-btn-surface w-full py-3 px-4 text-sm justify-between"
                >
                  <span>ดูสรุปรายชื่อรวมทั้งหมด</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
