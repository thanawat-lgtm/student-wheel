import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  AudioLines,
  CheckCircle2,
  ChevronLeft,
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
  Users,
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

  // Featured station index when browsing in idle mode (0 = อ.1-3 by default)
  const [featuredIndex, setFeaturedIndex] = useState(0);

  // Batch-reveal round states
  const [pendingRound, setPendingRound] = useState<Record<number, Announcement>>({});
  const [queue, setQueue] = useState<Announcement[]>([]);
  const [activeWinner, setActiveWinner] = useState<Announcement | null>(null);
  const [roundWinners, setRoundWinners] = useState<Announcement[]>([]);
  const [showSummary, setShowSummary] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);

  const seenAnnouncementIds = useRef<Set<number>>(new Set());
  const spinTimeoutsRef = useRef<Record<number, number>>({});
  const pendingRoundRef = useRef<Record<number, Announcement>>({});
  const sfxEnabledRef = useRef(sfxEnabled);
  const waitForAllRef = useRef(waitForAllStations);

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

  // 20-second spotlight timer + Confetti + Fanfare + Thai TTS for activeWinner
  useEffect(() => {
    if (!activeWinner || showSummary) return;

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
  }, [activeWinner, showSummary, sfxEnabled, ttsEnabled, handleNextWinner]);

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

  // Current main-stage station (either activeWinner's station during reveal, or featuredIndex in idle)
  const isRevealing = Boolean(activeWinner) && !showSummary;
  const mainStation = isRevealing
    ? stations.find((s) => s.id === activeWinner!.station_id) || stations[0]
    : stations[featuredIndex] || stations[0];
  const mainStat = stationStats[mainStation.id];
  const mainIsSpinning = Boolean(spinningStations[mainStation.id]);
  const mainIsPending = Boolean(pendingRound[mainStation.id]);

  // Right sidebar items:
  // - During revealing: show upcoming queue first, then already announced stations
  // - During idle: show the other 6 stations in order starting after featuredIndex
  const sidebarIdleStations = useMemo(() => {
    const ordered: Station[] = [];
    for (let offset = 1; offset < stations.length; offset++) {
      ordered.push(stations[(featuredIndex + offset) % stations.length]);
    }
    return ordered;
  }, [stations, featuredIndex]);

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
    <div className="min-h-screen nb-bg-canvas flex flex-col">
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
                  ไปหน้าจัดการระบบ (Admin)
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
        <div className="max-w-[1800px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Title & Live Status */}
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[14px] bg-[#5b2eff] border-2 border-[#161616] shadow-[3px_3px_0_#161616] text-white flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#161616] leading-tight">
                บอร์ดประกาศผลสุ่มรายชื่อนักเรียน
              </h1>
              <div className="flex items-center gap-2 text-xs font-bold mt-0.5">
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
              className="nb-btn nb-btn-surface px-3.5 py-2 text-sm"
              title="หน้าจัดการระบบ"
            >
              <Settings className="w-4 h-4" />
              <span className="hidden lg:inline">Admin</span>
            </Link>
          </div>
        </div>
      </header>

      {/* ====================================================================
          MAIN CONTENT: SPLIT-SCREEN SPOTLIGHT SHOWCASE (Left Big Stage + Right Lime Sidebar)
      ==================================================================== */}
      <main className="flex-1 max-w-[1800px] w-full mx-auto px-4 sm:px-6 py-5 flex">
        <div className="w-full flex-1 bg-white rounded-[24px] border-[3px] border-[#161616] shadow-[7px_7px_0_#161616] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[calc(100vh-118px)]">
          {/* LEFT STAGE (8/12): BIG FEATURED STATION OR SUMMARY LIST */}
          <section className="lg:col-span-8 xl:col-span-9 flex flex-col justify-between p-5 sm:p-8 lg:p-10 bg-white lg:border-r-[3px] border-[#161616]">
            {/* Top Row of Left Stage */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xl sm:text-2xl font-extrabold text-[#161616]">
                  {showSummary
                    ? 'สรุปรายชื่อผู้โชคดีทั้งหมด'
                    : isRevealing
                    ? 'กำลังประกาศผล'
                    : 'สถานีหลักบนเวที'}
                </span>

                {showSummary ? (
                  <span className="nb-pill bg-[#D9F99D] text-[#161616] px-3.5 py-1 text-sm">
                    ครบ {summaryList.length} สถานี
                  </span>
                ) : isRevealing ? (
                  <>
                    <span className="nb-pill bg-[#f7f7f2] text-[#161616] px-3.5 py-1 text-sm">
                      สถานีที่ {currentRevealStep} / {totalInRevealRound}
                    </span>
                    <span className="nb-pill bg-[#FEF08A] text-[#161616] px-3.5 py-1 text-sm">
                      <Clock className="w-4 h-4" />
                      {queue.length > 0
                        ? `สถานีถัดไปใน ${secondsLeft} วิ`
                        : `สรุปรวมใน ${secondsLeft} วิ`}
                    </span>
                  </>
                ) : (
                  <span className="nb-pill bg-[#f7f7f2] text-[#161616] px-3.5 py-1 text-sm">
                    <Users className="w-4 h-4 text-[#555555]" />
                    เหลือ {mainStat?.remainingCount ?? 0} / {mainStat?.totalCount ?? 0} คน
                  </span>
                )}
              </div>

              {/* Top-Right Stage Controls */}
              {showSummary ? (
                <button
                  type="button"
                  onClick={handleCloseSummary}
                  className="nb-btn nb-btn-primary px-4 py-2 text-sm"
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span>เริ่มรอบถัดไป</span>
                </button>
              ) : isRevealing ? (
                <button
                  type="button"
                  onClick={handleNextWinner}
                  className="nb-btn px-4 py-2 text-sm text-white"
                  style={{ backgroundColor: mainStation.color_hex }}
                >
                  <span>{queue.length > 0 ? 'สถานีถัดไป' : 'ดูสรุปรวมทั้งหมด'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFeaturedIndex((i) => (i - 1 + stations.length) % stations.length)
                    }
                    className="nb-btn p-2 text-white"
                    style={{ backgroundColor: mainStation.color_hex }}
                    title="สถานีก่อนหน้า"
                    aria-label="สถานีก่อนหน้า"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeaturedIndex((i) => (i + 1) % stations.length)}
                    className="nb-btn p-2 text-white"
                    style={{ backgroundColor: mainStation.color_hex }}
                    title="สถานีถัดไป"
                    aria-label="สถานีถัดไป"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>

            {/* BIG HERO CARD: Summary List OR Active Station */}
            {showSummary ? (
              <div
                key="summary-card"
                className="animate-stage-slide-up flex-1 flex flex-col rounded-[22px] border-[3px] border-[#161616] shadow-[6px_6px_0_#161616] overflow-hidden bg-white"
              >
                {/* Upper Purple Banner for Summary */}
                <div className="px-6 py-5 sm:py-6 flex items-center justify-center gap-4 bg-[#5b2eff] border-b-[3px] border-[#161616]">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white border-[3px] border-[#161616] shadow-[3px_3px_0_#161616] flex items-center justify-center shrink-0">
                    <Trophy className="w-6 h-6 sm:w-7 sm:h-7 text-[#5b2eff]" strokeWidth={2.3} />
                  </div>
                  <div className="inline-flex items-center gap-2 px-6 py-1.5 rounded-full bg-white border-[3px] border-[#161616] shadow-[4px_4px_0_#161616] text-xl sm:text-2xl font-extrabold text-[#161616]">
                    <span>สรุปรายชื่อผู้โชคดีทั้งหมด</span>
                  </div>
                </div>

                {/* Lower White Area: Clean Line-by-Line List */}
                <div className="flex-1 px-6 sm:px-10 py-5 sm:py-6 flex flex-col justify-center bg-white">
                  {summaryList.length === 0 ? (
                    <p className="text-center text-lg font-bold text-[#555555]">
                      ยังไม่มีรายชื่อผู้โชคดีที่ประกาศในรอบนี้
                    </p>
                  ) : (
                    <ul className="divide-y-2 divide-[#161616]/12 w-full max-w-4xl mx-auto">
                      {summaryList.map((item) => (
                        <li
                          key={item.id}
                          className="py-3 sm:py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5"
                        >
                          <span
                            className="shrink-0 sm:w-[230px] inline-flex items-center justify-center px-4 py-1.5 rounded-full border-2 border-[#161616] shadow-[2px_2px_0_#161616] text-sm sm:text-base font-extrabold text-white"
                            style={{ backgroundColor: item.color_hex }}
                          >
                            {item.station_name}
                          </span>
                          <span className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-[#161616] leading-snug break-words">
                            {item.student_name}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div
                key={isRevealing ? `reveal-${activeWinner!.id}` : `idle-${mainStation.id}`}
                className="animate-stage-slide-up flex-1 flex flex-col rounded-[22px] border-[3px] border-[#161616] shadow-[6px_6px_0_#161616] overflow-hidden bg-white"
              >
                {/* Upper Colored Showcase Banner */}
                <div
                  className="px-6 py-8 sm:py-11 flex flex-col items-center justify-center text-center border-b-[3px] border-[#161616]"
                  style={{ backgroundColor: mainStation.color_hex }}
                >
                  <div className="relative flex items-center justify-center mb-5">
                    {isRevealing && (
                      <>
                        <span className="animate-ripple-1 absolute w-28 h-28 sm:w-32 sm:h-32 rounded-full border-[4px] border-white/75 pointer-events-none" />
                        <span className="animate-ripple-2 absolute w-28 h-28 sm:w-32 sm:h-32 rounded-full border-[4px] border-[#161616]/50 pointer-events-none" />
                      </>
                    )}
                    <div className="relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white border-[3px] border-[#161616] shadow-[5px_5px_0_#161616] flex items-center justify-center">
                      {mainIsSpinning ? (
                        <Loader2
                          className="w-12 h-12 sm:w-14 sm:h-14 animate-spin"
                          style={{ color: mainStation.color_hex }}
                        />
                      ) : (
                        <Trophy
                          className="w-12 h-12 sm:w-14 sm:h-14"
                          style={{ color: mainStation.color_hex }}
                          strokeWidth={2.2}
                        />
                      )}
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-2.5 px-7 py-2 rounded-full bg-white border-[3px] border-[#161616] shadow-[4px_4px_0_#161616] text-xl sm:text-3xl font-extrabold text-[#161616]">
                    <span>{mainStation.name}</span>
                  </div>
                </div>

                {/* Lower White Content Area */}
                <div className="flex-1 px-6 sm:px-10 py-8 sm:py-10 flex flex-col items-center justify-center text-center bg-white">
                  {isRevealing ? (
                    <>
                      <p className="text-lg sm:text-2xl font-bold text-[#555555] mb-3">
                        ขอแสดงความยินดีกับผู้โชคดี
                      </p>
                      <h2 className="text-4xl sm:text-6xl xl:text-[78px] font-extrabold text-[#161616] tracking-tight leading-tight break-words max-w-full">
                        {activeWinner!.student_name}
                      </h2>
                    </>
                  ) : mainIsSpinning ? (
                    <div className="w-full max-w-xl flex flex-col items-center gap-4">
                      <span
                        className="nb-pill bg-white px-4 py-1 text-sm"
                        style={{ color: mainStation.color_hex }}
                      >
                        วงล้อกำลังหมุน...
                      </span>
                      <div
                        key={shuffleTick}
                        className="animate-slot-flicker w-full px-6 py-5 rounded-[18px] border-[3px] border-[#161616] shadow-[4px_4px_0_#161616] text-3xl sm:text-5xl font-extrabold text-[#161616] truncate"
                        style={{ backgroundColor: mainStation.light_hex }}
                      >
                        {getShuffleName(mainStation.id)}
                      </div>
                    </div>
                  ) : mainIsPending ? (
                    <div className="flex flex-col items-center gap-4">
                      <div className="w-16 h-16 rounded-[18px] bg-[#06c755] border-[3px] border-[#161616] shadow-[4px_4px_0_#161616] text-white flex items-center justify-center">
                        <CheckCircle2 className="w-9 h-9" />
                      </div>
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-[#161616]">
                        สุ่มรายชื่อเสร็จแล้ว!
                      </h2>
                      <span className="nb-pill bg-[#FEF08A] text-[#161616] px-5 py-1.5 text-base">
                        รอครบทุกสถานีเพื่อเริ่มประกาศผล ({pendingCount}/{expectedStationsCount})
                      </span>
                    </div>
                  ) : mainStat?.recentWinners[0] ? (
                    <>
                      <p className="text-base sm:text-xl font-bold text-[#555555] mb-2">
                        ผู้โชคดีล่าสุดของระดับชั้นนี้
                      </p>
                      <h2 className="text-4xl sm:text-5xl xl:text-6xl font-extrabold text-[#161616] leading-tight break-words max-w-full">
                        {mainStat.recentWinners[0].student_name}
                      </h2>
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-3 text-[#555555]">
                      <p className="text-2xl sm:text-3xl font-extrabold text-[#161616]">
                        รอการหมุนสุ่มจากเครื่องลูก...
                      </p>
                      <p className="text-sm sm:text-base font-semibold">
                        เมื่อเครื่องลูกทั้ง {expectedStationsCount} สถานีกดสุ่มครบ ระบบจะประกาศผลทีละชั้น ชั้นละ 20 วินาที
                      </p>
                    </div>
                  )}
                </div>

                {/* 20s Progress Bar (active during reveal) */}
                {isRevealing && (
                  <div className="h-4 w-full bg-[#f7f7f2] border-t-2 border-[#161616] overflow-hidden">
                    <div
                      key={`bar-${activeWinner!.id}`}
                      className="h-full w-full origin-left"
                      style={{
                        backgroundColor: mainStation.color_hex,
                        animation: `progress-shrink ${WINNER_MODAL_DURATION_MS}ms linear forwards`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Bottom Pagination Dots (7 stations) */}
            <div className="mt-5 flex items-center justify-center gap-2.5">
              {stations.map((s, idx) => {
                const isCurrent = !showSummary && s.id === mainStation.id;
                const isDone = showSummary
                  ? summaryList.some((w) => w.station_id === s.id)
                  : isRevealing
                  ? roundWinners.some((w) => w.station_id === s.id && w.id !== activeWinner?.id)
                  : Boolean(pendingRound[s.id]);
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={isRevealing}
                    onClick={() => {
                      setShowSummary(false);
                      setFeaturedIndex(idx);
                    }}
                    title={s.name}
                    aria-label={s.name}
                    className={`h-3.5 rounded-full border-2 border-[#161616] transition-all duration-300 ${
                      isCurrent
                        ? 'w-10 bg-[#161616]'
                        : isDone
                        ? 'w-3.5 bg-[#06c755]'
                        : 'w-3.5 bg-white hover:bg-[#f0f0ea]'
                    } ${isRevealing ? 'cursor-default' : 'cursor-pointer'}`}
                  />
                );
              })}
            </div>
          </section>

          {/* RIGHT SIDEBAR (4/12): LIME NEO-BRUTALIST QUEUE STACK */}
          <aside className="lg:col-span-4 xl:col-span-3 flex flex-col justify-between p-5 sm:p-6 bg-[#D9F99D]">
            <div className="flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold text-[#161616]">
                  {isRevealing ? `คิวประกาศถัดไป (${queue.length})` : 'สถานีอื่นๆ'}
                </h3>
                <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-white border-2 border-[#161616]">
                  {isRevealing ? 'ชั้นละ 20 วิ' : `สุ่มแล้ว ${pendingCount}/${expectedStationsCount}`}
                </span>
              </div>

              {/* Queue Cards Stack */}
              {isRevealing ? (
                queue.length === 0 ? (
                  <div
                    key="revealing-last"
                    className="bg-white rounded-[16px] border-2 border-[#161616] shadow-[4px_4px_0_#161616] p-5 text-center flex flex-col items-center gap-2.5 my-2"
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
                  <div key="revealing-queue" className="flex flex-col gap-3">
                    {queue.map((item, idx) => (
                      <div
                        key={`q-${item.id}`}
                        className={`rounded-[16px] border-2 border-[#161616] shadow-[4px_4px_0_#161616] px-4 py-3.5 flex items-center justify-between gap-2 ${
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
                            <p className="text-xs font-semibold text-[#555555]">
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
                <div key="idle-stations" className="flex flex-col gap-2.5">
                  {sidebarIdleStations.map((s) => {
                    const stat = stationStats[s.id];
                    const spinning = Boolean(spinningStations[s.id]);
                    const pending = Boolean(pendingRound[s.id]);
                    const idx = stations.findIndex((st) => st.id === s.id);

                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setShowSummary(false);
                          setFeaturedIndex(idx);
                        }}
                        className="w-full text-left bg-white hover:bg-[#f7f7f2] rounded-[16px] border-2 border-[#161616] shadow-[4px_4px_0_#161616] px-3.5 py-3 flex items-center justify-between gap-2 transition-transform active:translate-y-0.5 cursor-pointer"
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
                      </button>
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
