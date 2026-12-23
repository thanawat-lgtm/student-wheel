import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCw,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  DEFAULT_STATIONS,
  REALTIME_BROADCAST_CHANNEL,
} from '../constants/stations';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { unlockAudio } from '../lib/audio';
import type { Station, Student } from '../types/database';
import { VerticalSlotRoller, type SlotRollerHandle } from '../components/VerticalSlotRoller';
import { SupabaseWarningBanner } from '../components/SupabaseWarningBanner';

export function StationPage() {
  const { id } = useParams<{ id: string }>();
  const stationId = Number(id);
  const isValidStation = Number.isInteger(stationId) && stationId >= 1 && stationId <= 7;

  const fallbackStation = useMemo(
    () => DEFAULT_STATIONS.find((s) => s.id === stationId) || DEFAULT_STATIONS[0],
    [stationId]
  );

  const [station, setStation] = useState<Station>(fallbackStation);
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSpinning, setIsSpinning] = useState(false);
  const [realtimeOnline, setRealtimeOnline] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const rollerRef = useRef<SlotRollerHandle | null>(null);
  const broadcastChannelRef = useRef<RealtimeChannel | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setStation(fallbackStation);
  }, [fallbackStation]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    try {
      if (!document.fullscreenElement && !doc.webkitFullscreenElement) {
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
        } else {
          showToast('เบราว์เซอร์นี้ไม่รองรับโหมดเต็มจอ (แนะนำให้กดเพิ่มลงหน้าจอโฮม)');
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch {
      showToast('ไม่สามารถสลับโหมดเต็มจอบนอุปกรณ์นี้ได้');
    }
  };

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 4200);
  }, []);

  const fetchStationData = useCallback(async () => {
    if (!isValidStation || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    const [stationRes, studentsRes] = await Promise.all([
      supabase.from('stations').select('*').eq('id', stationId).maybeSingle(),
      supabase
        .from('students')
        .select('*')
        .eq('station_id', stationId)
        .order('id', { ascending: true }),
    ]);

    if (stationRes.data) {
      setStation(stationRes.data as Station);
    }
    if (studentsRes.data) {
      setAllStudents(studentsRes.data as Student[]);
    }
    setLoading(false);
  }, [isValidStation, stationId]);

  useEffect(() => {
    fetchStationData();
  }, [fetchStationData]);

  useEffect(() => {
    if (!isValidStation || !isSupabaseConfigured) return;

    const channel = supabase
      .channel(REALTIME_BROADCAST_CHANNEL)
      .on('broadcast', { event: 'data_reset' }, () => {
        fetchStationData();
      })
      .subscribe((status) => {
        setRealtimeOnline(status === 'SUBSCRIBED');
      });

    broadcastChannelRef.current = channel;

    const dbChannel = supabase
      .channel(`station-${stationId}-students`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'students',
          filter: `station_id=eq.${stationId}`,
        },
        () => {
          fetchStationData();
        }
      )
      .subscribe();

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      broadcastChannelRef.current = null;
      supabase.removeChannel(channel);
      supabase.removeChannel(dbChannel);
    };
  }, [isValidStation, stationId, fetchStationData]);

  const unpickedStudents = useMemo(
    () => allStudents.filter((s) => !s.is_picked),
    [allStudents]
  );

  const pickedHistory = useMemo(
    () =>
      allStudents
        .filter((s) => s.is_picked)
        .sort((a, b) => {
          const ta = a.picked_at ? new Date(a.picked_at).getTime() : 0;
          const tb = b.picked_at ? new Date(b.picked_at).getTime() : 0;
          return tb - ta;
        }),
    [allStudents]
  );

  const handleSpin = async () => {
    if (isSpinning || unpickedStudents.length === 0 || !rollerRef.current) return;

    await unlockAudio();
    setIsSpinning(true);

    const winnerIndex = Math.floor(Math.random() * unpickedStudents.length);
    const winner = unpickedStudents[winnerIndex];

    if (isSupabaseConfigured && broadcastChannelRef.current) {
      const sampleNames = unpickedStudents.slice(0, 20).map((s) => s.full_name);
      broadcastChannelRef.current
        .send({
          type: 'broadcast',
          event: 'station_spinning',
          payload: {
            station_id: station.id,
            sample_names: sampleNames,
          },
        })
        .catch(() => {});
    }

    await rollerRef.current.spinToWinner(winnerIndex);

    const pickedAt = new Date().toISOString();

    if (isSupabaseConfigured) {
      const [updateRes, insertRes] = await Promise.all([
        supabase
          .from('students')
          .update({ is_picked: true, picked_at: pickedAt })
          .eq('id', winner.id),
        supabase.from('announcements').insert({
          station_id: station.id,
          station_name: station.name,
          color_hex: station.color_hex,
          student_name: winner.full_name,
        }),
      ]);

      if (broadcastChannelRef.current) {
        broadcastChannelRef.current
          .send({
            type: 'broadcast',
            event: 'station_stopped',
            payload: { station_id: station.id },
          })
          .catch(() => {});
      }

      if (updateRes.error || insertRes.error) {
        showToast(`สุ่มได้ ${winner.full_name} (เกิดข้อผิดพลาดในการบันทึกฐานข้อมูล)`);
      } else {
        showToast(`สุ่มได้ ${winner.full_name} — ส่งขึ้นจอหลักแล้ว`);
      }
    } else {
      showToast(`สุ่มได้ ${winner.full_name} (โหมดออฟไลน์)`);
    }

    setAllStudents((prev) =>
      prev.map((s) =>
        s.id === winner.id ? { ...s, is_picked: true, picked_at: pickedAt } : s
      )
    );
    setIsSpinning(false);
  };

  if (!isValidStation) {
    return (
      <div className="min-h-screen nb-bg-canvas flex items-center justify-center p-4">
        <div className="nb-card max-w-md w-full p-8 text-center">
          <h1 className="text-xl font-extrabold text-[#161616] mb-2">ไม่พบสถานีที่ระบุ</h1>
          <p className="text-[#555555] text-sm mb-6">
            กรุณาเลือกหมายเลขสถานีตั้งแต่ 1 ถึง 7
          </p>
          <div className="grid grid-cols-4 gap-2.5 mb-6">
            {DEFAULT_STATIONS.map((s) => (
              <Link
                key={s.id}
                to={`/station/${s.id}`}
                className="nb-btn py-2 px-3 text-white text-sm"
                style={{ backgroundColor: s.color_hex }}
              >
                {s.short_name}
              </Link>
            ))}
          </div>
          <Link
            to="/display"
            className="text-sm font-bold text-[#5b2eff] hover:underline"
          >
            กลับไปหน้าจอประกาศผลหลัก
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] nb-bg-canvas flex flex-col">
      <SupabaseWarningBanner />

      {/* Top Station Bar (Responsive for Mobile, Tablet & Desktop) */}
      <header className="bg-white border-b-2 border-[#161616] sticky top-0 z-30">
        <div
          className="h-1.5 sm:h-2 w-full border-b-2 border-[#161616]"
          style={{ backgroundColor: station.color_hex }}
        />
        <div className="max-w-4xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2">
          {/* Station Name + Color Dot */}
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border-2 border-[#161616] shrink-0"
              style={{ backgroundColor: station.color_hex }}
            />
            <div className="min-w-0 flex items-center gap-1.5 sm:gap-2">
              <h1 className="text-sm sm:text-lg font-extrabold text-[#161616] truncate">
                {station.name}
              </h1>
              <span
                className="shrink-0 px-2 py-0.5 rounded-[8px] border-2 border-[#161616] shadow-[2px_2px_0_#161616] text-[11px] sm:text-xs font-extrabold text-white"
                style={{ backgroundColor: station.color_hex }}
              >
                สถานี {station.id}
              </span>
            </div>
          </div>

          {/* Right: Counter + Online Pill + Sound + Fullscreen */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
            <div className="nb-pill bg-white px-2 sm:px-2.5 py-1 text-[11px] sm:text-sm text-[#161616]">
              <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#555555]" />
              <span>
                {unpickedStudents.length}/{allStudents.length}
                <span className="hidden sm:inline"> คน</span>
              </span>
            </div>

            <div
              className={`nb-pill px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs ${
                realtimeOnline
                  ? 'bg-[#06c755] text-white'
                  : 'bg-[#f0f0ea] text-[#555555]'
              }`}
              title={realtimeOnline ? 'เชื่อมต่อออนไลน์แล้ว' : 'ออฟไลน์'}
            >
              {realtimeOnline ? (
                <>
                  <Wifi className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">ออนไลน์</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">ออฟไลน์</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="nb-btn nb-btn-surface p-1.5 sm:p-2"
              title="เปิด/ปิด เสียงติ๊ก"
              aria-label="เปิด/ปิด เสียงติ๊ก"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="nb-btn nb-btn-dark p-1.5 sm:p-2"
              title={isFullscreen ? 'ออกจากโหมดเต็มจอ' : 'โหมดเต็มจอ'}
              aria-label={isFullscreen ? 'ออกจากโหมดเต็มจอ' : 'โหมดเต็มจอ'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Slot Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-7 flex flex-col items-center justify-center gap-4 sm:gap-7">
        {loading ? (
          <div className="flex flex-col items-center gap-3 py-16 text-[#555555]">
            <Loader2 className="w-8 h-8 animate-spin" style={{ color: station.color_hex }} />
            <p className="text-sm font-bold">กำลังโหลดรายชื่อนักเรียน...</p>
          </div>
        ) : (
          <>
            <VerticalSlotRoller
              ref={rollerRef}
              students={unpickedStudents}
              stationName={station.name}
              primaryColor={station.color_hex}
              lightColor={station.light_hex}
              tickSoundEnabled={soundEnabled}
            />

            {/* Spin Action Button */}
            <div className="w-full max-w-3xl">
              <button
                type="button"
                onClick={handleSpin}
                disabled={isSpinning || unpickedStudents.length === 0}
                className={`nb-btn w-full py-3.5 sm:py-5 px-6 sm:px-8 text-xl sm:text-2xl md:text-3xl rounded-[16px] sm:rounded-[20px] ${
                  isSpinning || unpickedStudents.length === 0
                    ? 'bg-[#e5e5df] text-[#555555]'
                    : 'text-white'
                }`}
                style={
                  isSpinning || unpickedStudents.length === 0
                    ? undefined
                    : {
                        backgroundColor: station.color_hex,
                        boxShadow: '5px 5px 0px 0px #161616',
                      }
                }
              >
                {isSpinning ? (
                  <>
                    <Loader2 className="w-6 h-6 sm:w-7 sm:h-7 animate-spin" />
                    <span>กำลังสุ่ม...</span>
                  </>
                ) : unpickedStudents.length === 0 ? (
                  <span>สุ่มครบทุกคนแล้ว</span>
                ) : (
                  <>
                    <RotateCw className="w-6 h-6 sm:w-7 sm:h-7" />
                    <span>กดสุ่มรายชื่อ</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </main>

      {/* Neo-Brutalist Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md">
          <div className="bg-[#161616] text-white px-4 py-3 rounded-[14px] sm:rounded-[16px] border-2 border-[#06c755] shadow-[4px_4px_0_#06c755] flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#06c755] shrink-0" />
            <p className="text-xs sm:text-base font-bold leading-snug">{toastMessage}</p>
          </div>
        </div>
      )}

      {/* Collapsible Winner History Drawer */}
      <section className="bg-white border-t-2 border-[#161616] sticky bottom-0 z-20">
        <div className="max-w-4xl mx-auto">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#f7f7f2] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <History className="w-5 h-5" style={{ color: station.color_hex }} />
              <span className="font-bold text-[#161616] text-sm sm:text-base">
                ประวัติผู้โชคดีของชั้นนี้
              </span>
              <span
                className="nb-pill px-2.5 py-0.5 text-xs text-white"
                style={{ backgroundColor: station.color_hex }}
              >
                {pickedHistory.length} คน
              </span>
            </div>
            {historyOpen ? (
              <ChevronDown className="w-5 h-5 text-[#161616]" />
            ) : (
              <ChevronUp className="w-5 h-5 text-[#161616]" />
            )}
          </button>

          {historyOpen && (
            <div className="max-h-64 overflow-y-auto border-t-2 border-[#161616] px-4 py-3 bg-[#f7f7f2]">
              {pickedHistory.length === 0 ? (
                <p className="text-center text-sm font-medium text-[#555555] py-6">
                  ยังไม่มีผู้โชคดีในระดับชั้นนี้
                </p>
              ) : (
                <ul className="space-y-2">
                  {pickedHistory.map((st, idx) => (
                    <li
                      key={st.id}
                      className="px-3.5 py-2.5 rounded-[12px] bg-white border-2 border-[#161616] shadow-[2px_2px_0_#161616] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-6 h-6 rounded-full border-2 border-[#161616] flex items-center justify-center text-xs font-extrabold text-white shrink-0"
                          style={{ backgroundColor: station.color_hex }}
                        >
                          {pickedHistory.length - idx}
                        </span>
                        <span className="font-bold text-[#161616] text-sm sm:text-base truncate">
                          {st.full_name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#555555] shrink-0">
                        <Trophy className="w-3.5 h-3.5" style={{ color: station.color_hex }} />
                        <span>
                          {st.picked_at
                            ? new Date(st.picked_at).toLocaleTimeString('th-TH', {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })
                            : 'สุ่มแล้ว'}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
