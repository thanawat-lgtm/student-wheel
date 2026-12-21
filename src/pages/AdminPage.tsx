import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Monitor,
  QrCode,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  DEFAULT_STATIONS,
  REALTIME_BROADCAST_CHANNEL,
} from '../constants/stations';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Station, Student } from '../types/database';
import { ConfirmModal } from '../components/ConfirmModal';
import { SupabaseWarningBanner } from '../components/SupabaseWarningBanner';

type ConfirmAction =
  | { type: 'reset_station'; station: Station }
  | { type: 'reset_all' }
  | { type: 'replace_students'; station: Station; names: string[] }
  | null;

export function AdminPage() {
  const [stations, setStations] = useState<Station[]>(DEFAULT_STATIONS);
  const [students, setStudents] = useState<Student[]>([]);
  const [activeStationId, setActiveStationId] = useState<number>(1);
  const [bulkText, setBulkText] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const fetchData = useCallback(async () => {
    if (!isSupabaseConfigured) return;

    const [stationsRes, studentsRes] = await Promise.all([
      supabase.from('stations').select('*').order('id', { ascending: true }),
      supabase.from('students').select('*').order('id', { ascending: true }),
    ]);

    if (stationsRes.data && stationsRes.data.length > 0) {
      setStations(stationsRes.data as Station[]);
    }
    if (studentsRes.data) {
      setStudents(studentsRes.data as Student[]);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const broadcastDataReset = async () => {
    if (!isSupabaseConfigured) return;
    const channel = supabase.channel(REALTIME_BROADCAST_CHANNEL);
    await channel.subscribe();
    await channel.send({
      type: 'broadcast',
      event: 'data_reset',
      payload: { ts: Date.now() },
    });
    await supabase.removeChannel(channel);
  };

  const activeStation = useMemo(
    () => stations.find((s) => s.id === activeStationId) || stations[0],
    [stations, activeStationId]
  );

  const studentsByStation = useMemo(() => {
    const map: Record<number, Student[]> = {};
    stations.forEach((s) => {
      map[s.id] = [];
    });
    students.forEach((st) => {
      if (!map[st.station_id]) map[st.station_id] = [];
      map[st.station_id].push(st);
    });
    return map;
  }, [stations, students]);

  const activeStudents = studentsByStation[activeStationId] || [];
  const parsedNames = useMemo(
    () =>
      bulkText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
    [bulkText]
  );

  const handleBulkAppend = async () => {
    if (parsedNames.length === 0) return;
    if (!isSupabaseConfigured) {
      showFeedback('error', 'กรุณาตั้งค่า Supabase ในไฟล์ .env ก่อนบันทึกข้อมูล');
      return;
    }

    setSaving(true);
    const rows = parsedNames.map((full_name) => ({
      station_id: activeStationId,
      full_name,
      is_picked: false,
    }));

    const { error } = await supabase.from('students').insert(rows);
    setSaving(false);

    if (error) {
      showFeedback('error', `บันทึกไม่สำเร็จ: ${error.message}`);
      return;
    }

    setBulkText('');
    await fetchData();
    await broadcastDataReset();
    showFeedback(
      'success',
      `เพิ่มรายชื่อ ${parsedNames.length} คน ในระดับชั้น ${activeStation.name} เรียบร้อยแล้ว`
    );
  };

  const handleDeleteStudent = async (studentId: number) => {
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.from('students').delete().eq('id', studentId);
    if (error) {
      showFeedback('error', `ลบรายชื่อไม่สำเร็จ: ${error.message}`);
      return;
    }
    setStudents((prev) => prev.filter((s) => s.id !== studentId));
  };

  const handleExecuteConfirm = async () => {
    if (!confirmAction) return;
    if (!isSupabaseConfigured) {
      showFeedback('error', 'กรุณาตั้งค่า Supabase ในไฟล์ .env ก่อนดำเนินการ');
      setConfirmAction(null);
      return;
    }

    setSaving(true);
    try {
      if (confirmAction.type === 'reset_station') {
        const sid = confirmAction.station.id;
        const [stRes, annRes] = await Promise.all([
          supabase
            .from('students')
            .update({ is_picked: false, picked_at: null })
            .eq('station_id', sid),
          supabase.from('announcements').delete().eq('station_id', sid),
        ]);
        if (stRes.error || annRes.error) {
          throw new Error(stRes.error?.message || annRes.error?.message);
        }
        await fetchData();
        await broadcastDataReset();
        showFeedback(
          'success',
          `ล้างผลสุ่มของ ${confirmAction.station.name} เรียบร้อยแล้ว`
        );
      } else if (confirmAction.type === 'reset_all') {
        const [stRes, annRes] = await Promise.all([
          supabase
            .from('students')
            .update({ is_picked: false, picked_at: null })
            .gt('id', 0),
          supabase.from('announcements').delete().gt('id', 0),
        ]);
        if (stRes.error || annRes.error) {
          throw new Error(stRes.error?.message || annRes.error?.message);
        }
        await fetchData();
        await broadcastDataReset();
        showFeedback('success', 'รีเซ็ตผลสุ่มและประวัติประกาศผลทั้ง 7 ชั้นเรียบร้อยแล้ว');
      } else if (confirmAction.type === 'replace_students') {
        const sid = confirmAction.station.id;
        const delRes = await supabase.from('students').delete().eq('station_id', sid);
        if (delRes.error) throw new Error(delRes.error.message);

        const annRes = await supabase.from('announcements').delete().eq('station_id', sid);
        if (annRes.error) throw new Error(annRes.error.message);

        const rows = confirmAction.names.map((full_name) => ({
          station_id: sid,
          full_name,
          is_picked: false,
        }));
        const insRes = await supabase.from('students').insert(rows);
        if (insRes.error) throw new Error(insRes.error.message);

        setBulkText('');
        await fetchData();
        await broadcastDataReset();
        showFeedback(
          'success',
          `แทนที่รายชื่อใหม่ ${confirmAction.names.length} คน ในชั้น ${confirmAction.station.name} แล้ว`
        );
      }
    } catch (err) {
      showFeedback(
        'error',
        `เกิดข้อผิดพลาด: ${err instanceof Error ? err.message : 'ไม่ทราบสาเหตุ'}`
      );
    } finally {
      setSaving(false);
      setConfirmAction(null);
    }
  };

  const handleCopyUrl = async (stationId: number) => {
    const url = `${origin}/station/${stationId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(stationId);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === stationId ? null : curr));
      }, 2000);
    } catch {
      showFeedback('error', 'ไม่สามารถคัดลอกลิงก์อัตโนมัติได้');
    }
  };

  const confirmModalProps = useMemo(() => {
    if (!confirmAction) return null;
    if (confirmAction.type === 'reset_station') {
      return {
        title: `ล้างผลสุ่มเฉพาะ ${confirmAction.station.name}?`,
        description:
          'นักเรียนทุกคนในระดับชั้นนี้จะกลับเข้าสู่วงล้อ (ยังไม่ถูกสุ่ม) และประวัติประกาศผลของชั้นนี้จะถูกลบออก',
        confirmLabel: 'ยืนยันล้างผลสุ่มชั้นนี้',
      };
    }
    if (confirmAction.type === 'reset_all') {
      return {
        title: 'รีเซ็ตใหม่ทั้งหมด 7 ชั้น?',
        description:
          'ระบบจะล้างประวัติผู้โชคดีบนหน้าจอหลักทั้งหมด และนำรายชื่อนักเรียนทุกชั้นกลับเข้าสู่วงล้อเพื่อเริ่มรอบใหม่',
        confirmLabel: 'ยืนยันรีเซ็ตทั้งหมด 7 ชั้น',
      };
    }
    return {
      title: `แทนที่รายชื่อเดิมของ ${confirmAction.station.name}?`,
      description: `รายชื่อเดิมทั้งหมดในชั้นนี้จะถูกลบและแทนที่ด้วยรายชื่อใหม่จำนวน ${confirmAction.names.length} คน`,
      confirmLabel: 'ยืนยันแทนที่รายชื่อ',
    };
  }, [confirmAction]);

  return (
    <div className="min-h-screen nb-bg-canvas flex flex-col">
      <SupabaseWarningBanner />

      {/* Header */}
      <header className="bg-white border-b-2 border-[#161616] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#161616]">
              จัดการระบบวงล้อสุ่ม 7 สถานี (Admin)
            </h1>
            <p className="text-xs sm:text-sm font-medium text-[#555555]">
              นำเข้ารายชื่อนักเรียน คัดลอก QR Code แจกเครื่องลูก และรีเซ็ตผลสุ่ม
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/display"
              className="nb-btn nb-btn-primary px-4 py-2.5 text-sm"
            >
              <Monitor className="w-4 h-4" />
              <span>เปิดหน้าจอประกาศผลหลัก</span>
            </Link>

            <button
              type="button"
              onClick={() => setConfirmAction({ type: 'reset_all' })}
              className="nb-btn px-4 py-2.5 text-sm text-white"
              style={{ backgroundColor: '#E11D48' }}
            >
              <RotateCcw className="w-4 h-4" />
              <span>รีเซ็ตใหม่ทั้งหมด 7 ชั้น</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-7 space-y-8">
        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`px-4 py-3.5 rounded-[14px] border-2 border-[#161616] shadow-[3px_3px_0_#161616] text-sm font-bold flex items-center gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-[#06c755] text-white'
                : 'bg-[#E11D48] text-white'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Section 1: 7-Station Tabs + Student Management & Bulk Import */}
        <section className="nb-card overflow-hidden">
          {/* Station Tabs */}
          <div className="border-b-2 border-[#161616] bg-[#f7f7f2] px-4 py-3 flex items-center gap-2 overflow-x-auto">
            {stations.map((s) => {
              const isActive = s.id === activeStationId;
              const list = studentsByStation[s.id] || [];
              const remaining = list.filter((st) => !st.is_picked).length;

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveStationId(s.id)}
                  className={`shrink-0 px-3.5 py-2 rounded-[12px] text-sm font-bold border-2 border-[#161616] transition-all flex items-center gap-2 cursor-pointer ${
                    isActive
                      ? 'text-white shadow-[3px_3px_0_#161616] -translate-y-0.5'
                      : 'bg-white text-[#161616] hover:bg-[#f0f0ea]'
                  }`}
                  style={isActive ? { backgroundColor: s.color_hex } : undefined}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-[#161616]"
                    style={{ backgroundColor: isActive ? '#FFFFFF' : s.color_hex }}
                  />
                  <span>{s.short_name}</span>
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-full border border-[#161616] font-extrabold ${
                      isActive ? 'bg-white text-[#161616]' : 'bg-[#f7f7f2] text-[#161616]'
                    }`}
                  >
                    {remaining}/{list.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Station Panel */}
          <div className="p-5 sm:p-6 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-3">
                <span
                  className="px-3.5 py-1.5 rounded-[12px] border-2 border-[#161616] shadow-[2px_2px_0_#161616] text-sm font-extrabold text-white"
                  style={{ backgroundColor: activeStation.color_hex }}
                >
                  สถานี {activeStation.id}
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-[#161616]">
                    {activeStation.name}
                  </h2>
                  <p className="text-xs font-semibold text-[#555555]">
                    คงเหลือรอสุ่ม {activeStudents.filter((s) => !s.is_picked).length} คน จากทั้งหมด{' '}
                    {activeStudents.length} คน
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  to={`/station/${activeStation.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="nb-btn nb-btn-surface px-3.5 py-2 text-sm"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>เปิดวงล้อชั้นนี้</span>
                </Link>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({ type: 'reset_station', station: activeStation })
                  }
                  className="nb-btn px-3.5 py-2 text-sm bg-[#FEF08A] text-[#161616]"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>ล้างผลสุ่มเฉพาะชั้นนี้</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left: Bulk Import from Excel */}
              <div className="bg-[#f7f7f2] rounded-[18px] border-2 border-[#161616] shadow-[3px_3px_0_#161616] p-4 sm:p-5 flex flex-col">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="bulk-import"
                    className="font-extrabold text-[#161616] text-sm flex items-center gap-2"
                  >
                    <Upload className="w-4 h-4 text-[#5b2eff]" />
                    <span>นำเข้ารายชื่อแบบ Bulk Import (Copy จาก Excel)</span>
                  </label>
                  <span className="nb-pill bg-white px-2.5 py-0.5 text-xs text-[#161616]">
                    {parsedNames.length} รายชื่อ
                  </span>
                </div>
                <p className="text-xs font-medium text-[#555555] mb-3">
                  วางรายชื่อนักเรียน 1 บรรทัดต่อ 1 คน ระบบจะตัดช่องว่างและบรรทัดว่างให้อัตโนมัติ
                </p>

                <textarea
                  id="bulk-import"
                  rows={8}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={'ด.ช.สมชาย ใจดี\nด.ญ.สมหญิง รักเรียน\nด.ช.ต้นกล้า พัฒนา'}
                  className="nb-input w-full flex-1 p-3 text-sm text-[#161616] placeholder:text-[#555555]/60 resize-y"
                />

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={saving || parsedNames.length === 0}
                    onClick={handleBulkAppend}
                    className="nb-btn flex-1 min-w-[160px] py-2.5 px-4 text-sm text-white"
                    style={{ backgroundColor: '#5b2eff' }}
                  >
                    {saving ? 'กำลังบันทึก...' : `เพิ่มต่อท้าย (${parsedNames.length} คน)`}
                  </button>

                  <button
                    type="button"
                    disabled={saving || parsedNames.length === 0}
                    onClick={() =>
                      setConfirmAction({
                        type: 'replace_students',
                        station: activeStation,
                        names: parsedNames,
                      })
                    }
                    className="nb-btn nb-btn-surface py-2.5 px-4 text-sm"
                  >
                    แทนที่รายชื่อเดิมทั้งหมด
                  </button>
                </div>
              </div>

              {/* Right: Current Student List */}
              <div className="bg-white rounded-[18px] border-2 border-[#161616] shadow-[3px_3px_0_#161616] flex flex-col overflow-hidden max-h-[388px]">
                <div className="px-4 py-3 bg-[#f7f7f2] border-b-2 border-[#161616] flex items-center justify-between">
                  <span className="font-extrabold text-[#161616] text-sm flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#5b2eff]" />
                    <span>รายชื่อนักเรียนในชั้น ({activeStudents.length} คน)</span>
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[#161616]/15">
                  {activeStudents.length === 0 ? (
                    <div className="py-12 text-center text-sm font-semibold text-[#555555]">
                      ยังไม่มีรายชื่อนักเรียนในระดับชั้นนี้
                    </div>
                  ) : (
                    activeStudents.map((st, idx) => (
                      <div
                        key={st.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#f7f7f2]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-extrabold text-[#555555] w-6 text-right shrink-0">
                            {idx + 1}.
                          </span>
                          <span
                            className={`text-sm font-bold truncate ${
                              st.is_picked ? 'line-through text-[#555555]/60' : 'text-[#161616]'
                            }`}
                          >
                            {st.full_name}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border border-[#161616] ${
                              st.is_picked
                                ? 'bg-[#f0f0ea] text-[#555555]'
                                : 'bg-[#06c755] text-white'
                            }`}
                          >
                            {st.is_picked ? 'สุ่มแล้ว' : 'รอสุ่ม'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteStudent(st.id)}
                            className="p-1.5 rounded-[8px] border border-transparent hover:border-[#161616] text-[#555555] hover:text-[#E11D48] hover:bg-white transition-colors cursor-pointer"
                            title="ลบรายชื่อนี้"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: QR Codes & Station Links for all 7 devices */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[14px] bg-[#5b2eff] border-2 border-[#161616] shadow-[3px_3px_0_#161616] text-white flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#161616]">
                QR Code และลิงก์เครื่องลูกทั้ง 7 สถานี
              </h2>
              <p className="text-xs sm:text-sm font-medium text-[#555555]">
                ให้ครูประจำแต่ละระดับชั้นใช้มือถือหรือแท็บเล็ตสแกนเพื่อเปิดหน้าวงล้อของชั้นตัวเอง
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {stations.map((s) => {
              const stationUrl = `${origin}/station/${s.id}`;
              const isCopied = copiedId === s.id;

              return (
                <div
                  key={s.id}
                  className="nb-card overflow-hidden flex flex-col"
                >
                  <div className="p-4 flex flex-col items-center text-center flex-1">
                    <span
                      className="nb-pill px-3 py-0.5 text-xs text-white mb-2"
                      style={{ backgroundColor: s.color_hex }}
                    >
                      สถานี {s.id} • {s.short_name}
                    </span>
                    <h3 className="font-extrabold text-[#161616] text-sm mb-4">
                      {s.name}
                    </h3>

                    <div className="p-3 rounded-[16px] border-2 border-[#161616] shadow-[3px_3px_0_#161616] bg-white mb-4">
                      <QRCodeSVG
                        value={stationUrl}
                        size={140}
                        level="M"
                        fgColor="#161616"
                        bgColor="#FFFFFF"
                      />
                    </div>

                    <p className="text-[11px] font-mono font-semibold text-[#555555] break-all bg-[#f7f7f2] px-2.5 py-1.5 rounded-[10px] border border-[#161616] w-full mb-3.5">
                      {stationUrl}
                    </p>

                    <div className="mt-auto w-full flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(s.id)}
                        className={`nb-btn flex-1 py-2 px-3 text-xs ${
                          isCopied ? 'nb-btn-success' : 'nb-btn-surface'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>คัดลอกแล้ว</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>คัดลอกลิงก์</span>
                          </>
                        )}
                      </button>

                      <Link
                        to={`/station/${s.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="nb-btn p-2 text-white"
                        style={{ backgroundColor: s.color_hex }}
                        title={`เปิด ${s.name}`}
                      >
                        <ExternalLink className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Custom Confirmation Modal (No window.confirm) */}
      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmModalProps?.title || ''}
        description={confirmModalProps?.description || ''}
        confirmLabel={confirmModalProps?.confirmLabel || 'ยืนยัน'}
        loading={saving}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleExecuteConfirm}
      />
    </div>
  );
}
