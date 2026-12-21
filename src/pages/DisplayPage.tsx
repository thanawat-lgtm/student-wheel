import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AudioLines,
  Clock,
  Maximize2,
  Megaphone,
  Minimize2,
  Play,
  Radio,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  DEFAULT_STATIONS,
  REALTIME_BROADCAST_CHANNEL,
} from '../constants/stations';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { playSpinStartSound, stopThaiSpeech, unlockAudio } from '../lib/audio';
import type {
  Announcement,
  SpinBroadcastPayload,
  Station,
  Student,
} from '../types/database';
import { StationDisplayCard } from '../components/StationDisplayCard';
import { WinnerModal } from '../components/WinnerModal';
import { SupabaseWarningBanner } from '../components/SupabaseWarningBanner';

export function DisplayPage() {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [stations, setStations] = useState<Station[]>(DEFAULT_STATIONS);
  const [students, setStudents] = useState<Student[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [waitForAllStations, setWaitForAllStations] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const [spinningStations, setSpinningStations] = useState<Record<number, boolean>>({});
  const [broadcastSamples, setBroadcastSamples] = useState<Record<number, string[]>>({});
  const [lockingStationId, setLockingStationId] = useState<number | null>(null);

  // Batch-reveal buffer: holds newly finished station results until all active stations finish
  const [pendingRound, setPendingRound] = useState<Record<number, Announcement>>({});

  const [queue, setQueue] = useState<Announcement[]>([]);
  const [activeWinner, setActiveWinner] = useState<Announcement | null>(null);
  const [roundWinners, setRoundWinners] = useState<Announcement[]>([]);
  const [showSummary, setShowSummary] = useState(false);

  const seenAnnouncementIds = useRef<Set<number>>(new Set());
  const spinTimeoutsRef = useRef<Record<number, number>>({});
  const sfxEnabledRef = useRef(sfxEnabled);
  const waitForAllRef = useRef(waitForAllStations);

  useEffect(() => {
    sfxEnabledRef.current = sfxEnabled;
  }, [sfxEnabled]);

  useEffect(() => {
    waitForAllRef.current = waitForAllStations;
  }, [waitForAllStations]);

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

  // Reveal next winner from queue one station at a time (20s each)
  useEffect(() => {
    if (!activeWinner && !showSummary && queue.length > 0) {
      const [next, ...rest] = queue;
      setActiveWinner(next);
      setQueue(rest);
      setRoundWinners((prev) =>
        prev.some((a) => a.id === next.id) ? prev : [...prev, next]
      );

      // Reveal on the board card right when this station's turn starts
      setAnnouncements((prev) =>
        prev.some((a) => a.id === next.id) ? prev : [next, ...prev]
      );
      setLockingStationId(next.station_id);
      window.setTimeout(() => {
        setLockingStationId((curr) => (curr === next.station_id ? null : curr));
      }, 700);
    }
  }, [activeWinner, showSummary, queue]);

  const handleNextWinner = useCallback(() => {
    setActiveWinner(null);
    if (queue.length === 0) {
      // Last station finished -> show Grand Summary of all winners in this round!
      setShowSummary(true);
    }
  }, [queue.length]);

  const handleJumpToSummary = useCallback(() => {
    // Move all remaining queued items into revealed & roundWinners, then open Grand Summary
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
    setShowSummary(false);
    setActiveWinner(null);
    setQueue([]);
    setRoundWinners([]);
  }, []);

  const triggerRevealNow = useCallback(() => {
    setPendingRound((current) => {
      const items = Object.values(current).sort((a, b) => a.station_id - b.station_id);
      if (items.length === 0) return current;
      setShowSummary(false);
      setRoundWinners([]);
      setQueue((prev) => [...prev, ...items]);
      return {};
    });
  }, []);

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
        setPendingRound({});
        setQueue([]);
        setActiveWinner(null);
        setRoundWinners([]);
        setShowSummary(false);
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
            // Hold in pendingRound until all active stations have spun
            setPendingRound((prev) => {
              // If the same station spun a second time before reveal, keep the newest & push older
              const existing = prev[newAnnouncement.station_id];
              if (existing) {
                setQueue((q) => [...q, existing]);
              }
              return {
                ...prev,
                [newAnnouncement.station_id]: newAnnouncement,
              };
            });
          } else {
            // Immediate announcement mode
            setQueue((prev) => [...prev, newAnnouncement]);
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

  // Number of stations expected in this round (all stations that still have students or just spun)
  const expectedStationsCount = useMemo(() => {
    const activeCount = stations.filter(
      (s) => (stationStats[s.id]?.remainingCount ?? 0) > 0 || Boolean(pendingRound[s.id])
    ).length;
    return activeCount > 0 ? activeCount : stations.length;
  }, [stations, stationStats, pendingRound]);

  const pendingCount = Object.keys(pendingRound).length;
  const anySpinning = Object.values(spinningStations).some(Boolean);

  // Auto-start announcing station-by-station (1 -> 7, 20s each) once all active stations finish spinning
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
      // Ignore fullscreen API rejections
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
        // Turning off wait mode flushes any waiting results into the queue
        triggerRevealNow();
      }
      return !prev;
    });
  };

  const mostRecentStationId = announcements.length > 0 ? announcements[0].station_id : null;
  const topRowStations = stations.slice(0, 4);
  const bottomRowStations = stations.slice(4, 7);
  const totalQueuedCount = queue.length + (activeWinner ? 1 : 0);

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

          {/* Right: Batch Reveal Status + Manual Trigger + Audio Toggles + Fullscreen + Admin */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Wait-for-all Mode Toggle */}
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
                  : `รอประกาศ ${queue.length} คิว`}
              </span>
            </button>

            {/* Manual Reveal Now Button (shown when some stations are waiting) */}
            {waitForAllStations && pendingCount > 0 && (
              <button
                type="button"
                onClick={triggerRevealNow}
                className="nb-btn nb-btn-primary px-3.5 py-2 text-sm"
                title="เริ่มประกาศผลสถานีที่สุ่มเสร็จแล้วทันที"
              >
                <Megaphone className="w-4 h-4" />
                <span>ประกาศผลเลย ({pendingCount})</span>
              </button>
            )}

            {/* Queue indicator when announcing */}
            {totalQueuedCount > 0 && (
              <div className="nb-pill px-3.5 py-2 text-sm bg-[#FEF08A] text-[#161616]">
                <span className="w-2.5 h-2.5 rounded-full border border-[#161616] bg-[#E11D48] animate-ping" />
                <span>กำลังประกาศ • เหลือ {queue.length} คิว</span>
              </div>
            )}

            {/* SFX Toggle */}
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

            {/* Thai TTS Toggle */}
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

            {/* Fullscreen Button */}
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

            {/* Admin Link */}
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

      {/* Main 7-Station Board: Larger Cards (Top 4 + Bottom 3 Centered) */}
      <main className="flex-1 max-w-[1800px] w-full mx-auto px-5 sm:px-8 py-6 flex flex-col justify-center gap-7">
        {/* Top Row: 4 Stations */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 xl:gap-7">
          {topRowStations.map((station) => {
            const stat = stationStats[station.id];
            const pool = broadcastSamples[station.id]?.length
              ? broadcastSamples[station.id]
              : stat?.unpickedNames || [];

            return (
              <StationDisplayCard
                key={station.id}
                station={station}
                latestWinner={stat?.recentWinners[0] ?? null}
                recentWinners={stat?.recentWinners ?? []}
                remainingCount={stat?.remainingCount ?? 0}
                totalCount={stat?.totalCount ?? 0}
                isSpinning={Boolean(spinningStations[station.id])}
                isPendingReveal={Boolean(pendingRound[station.id])}
                isMostRecent={mostRecentStationId === station.id}
                isLockingIn={lockingStationId === station.id}
                shufflePool={pool}
              />
            );
          })}
        </div>

        {/* Bottom Row: 3 Stations Centered */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 xl:gap-7 lg:w-[76%] lg:mx-auto">
          {bottomRowStations.map((station) => {
            const stat = stationStats[station.id];
            const pool = broadcastSamples[station.id]?.length
              ? broadcastSamples[station.id]
              : stat?.unpickedNames || [];

            return (
              <StationDisplayCard
                key={station.id}
                station={station}
                latestWinner={stat?.recentWinners[0] ?? null}
                recentWinners={stat?.recentWinners ?? []}
                remainingCount={stat?.remainingCount ?? 0}
                totalCount={stat?.totalCount ?? 0}
                isSpinning={Boolean(spinningStations[station.id])}
                isPendingReveal={Boolean(pendingRound[station.id])}
                isMostRecent={mostRecentStationId === station.id}
                isLockingIn={lockingStationId === station.id}
                shufflePool={pool}
              />
            );
          })}
        </div>
      </main>

      {/* Split-Screen Spotlight Showcase (20s per station) + Grand Summary */}
      <WinnerModal
        winner={activeWinner}
        upcomingQueue={queue}
        roundWinners={roundWinners}
        showSummary={showSummary}
        sfxEnabled={sfxEnabled}
        ttsEnabled={ttsEnabled}
        onNext={handleNextWinner}
        onJumpToSummary={handleJumpToSummary}
        onCloseSummary={handleCloseSummary}
      />
    </div>
  );
}
