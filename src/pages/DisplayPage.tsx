import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AudioLines,
  Maximize2,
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
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const [spinningStations, setSpinningStations] = useState<Record<number, boolean>>({});
  const [broadcastSamples, setBroadcastSamples] = useState<Record<number, string[]>>({});
  const [lockingStationId, setLockingStationId] = useState<number | null>(null);

  const [queue, setQueue] = useState<Announcement[]>([]);
  const [activeWinner, setActiveWinner] = useState<Announcement | null>(null);

  const seenAnnouncementIds = useRef<Set<number>>(new Set());
  const spinTimeoutsRef = useRef<Record<number, number>>({});
  const sfxEnabledRef = useRef(sfxEnabled);

  useEffect(() => {
    sfxEnabledRef.current = sfxEnabled;
  }, [sfxEnabled]);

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

  useEffect(() => {
    if (!activeWinner && queue.length > 0) {
      const [next, ...rest] = queue;
      setActiveWinner(next);
      setQueue(rest);
    }
  }, [activeWinner, queue]);

  const handleDismissWinner = useCallback(() => {
    setActiveWinner(null);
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
        setQueue([]);
        setActiveWinner(null);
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
          setLockingStationId(newAnnouncement.station_id);
          window.setTimeout(() => {
            setLockingStationId((curr) => (curr === newAnnouncement.station_id ? null : curr));
          }, 700);

          setAnnouncements((prev) => [newAnnouncement, ...prev]);
          setQueue((prev) => [...prev, newAnnouncement]);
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

  const mostRecentStationId = announcements.length > 0 ? announcements[0].station_id : null;
  const topRowStations = stations.slice(0, 4);
  const bottomRowStations = stations.slice(4, 7);
  const totalQueuedCount = queue.length + (activeWinner ? 1 : 0);

  return (
    <div className="min-h-screen nb-bg-canvas flex flex-col">
      <SupabaseWarningBanner />

      {/* Audio Unlock Overlay (Neo-Brutalist Modal) */}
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
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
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

          {/* Right: Queue Badge + Audio Toggles + Fullscreen + Admin */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Queue Status Badge */}
            <div
              className={`nb-pill px-3.5 py-2 text-sm ${
                totalQueuedCount > 0
                  ? 'bg-[#FEF08A] text-[#161616]'
                  : 'bg-[#f7f7f2] text-[#161616]'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full border border-[#161616] ${
                  totalQueuedCount > 0 ? 'bg-[#E11D48] animate-ping' : 'bg-[#06c755]'
                }`}
              />
              <span>รอประกาศ {queue.length} คิว</span>
            </div>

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

      {/* Main 7-Station Board: Top 4 Cards + Bottom 3 Centered Cards */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-7 flex flex-col justify-center gap-6">
        {/* Top Row: 4 Stations */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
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
                isMostRecent={mostRecentStationId === station.id}
                isLockingIn={lockingStationId === station.id}
                shufflePool={pool}
              />
            );
          })}
        </div>

        {/* Bottom Row: 3 Stations Centered */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:w-3/4 lg:mx-auto">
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
                isMostRecent={mostRecentStationId === station.id}
                isLockingIn={lockingStationId === station.id}
                shufflePool={pool}
              />
            );
          })}
        </div>
      </main>

      {/* Winner Queue Modal */}
      <WinnerModal
        winner={activeWinner}
        remainingQueueCount={queue.length}
        sfxEnabled={sfxEnabled}
        ttsEnabled={ttsEnabled}
        onDismiss={handleDismissWinner}
      />
    </div>
  );
}
