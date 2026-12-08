import { supabase } from './src/lib/supabase';
import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';

interface RoomConfig {
  name: string;
  roomCode: string;
  roomId: string;
  renderScript: string;
  scratchJson: string;
  classLog: string;
}

const MASTER_LOG = 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/HE_THONG_CAP_NHAT_REALTIME.log';

const ROOM_CONFIGS: Record<string, RoomConfig> = {
  // LỚP 6
  '433d893a-9152-4900-b9d6-ddf3118ce580': {
    name: 'LỚP 6',
    roomCode: '0RAAY',
    roomId: '433d893a-9152-4900-b9d6-ddf3118ce580',
    renderScript: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_6/KET_QUA_WED 6/render_bang_diem_web_lop6.py',
    scratchJson: 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop6_web_submissions.json',
    classLog: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_6/KET_QUA_WED 6/auto_update.log'
  },
  // LỚP 7
  'ab2d867f-6140-41c6-8ae7-b099a939445b': {
    name: 'LỚP 7',
    roomCode: 'GCJXN',
    roomId: 'ab2d867f-6140-41c6-8ae7-b099a939445b',
    renderScript: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_7/KET_QUA_WED 7/render_bang_diem_web_lop7.py',
    scratchJson: 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop7_web_submissions.json',
    classLog: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_7/KET_QUA_WED 7/auto_update.log'
  },
  // LỚP 81
  'b9cd8034-f02b-4df0-ba28-b0028960b038': {
    name: 'LỚP 81',
    roomCode: '5RKPD',
    roomId: 'b9cd8034-f02b-4df0-ba28-b0028960b038',
    renderScript: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_81/KET_QUA_WED L81/render_bang_diem_web_lop81.py',
    scratchJson: 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop81_web_submissions.json',
    classLog: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_81/KET_QUA_WED L81/auto_update.log'
  },
  // LỚP 82
  'b2e39e83-8b18-42fc-a388-c1294b328000': {
    name: 'LỚP 82',
    roomCode: '3WVVN',
    roomId: 'b2e39e83-8b18-42fc-a388-c1294b328000',
    renderScript: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_82/KET_QUA_WED L82/render_bang_diem_web_lop82.py',
    scratchJson: 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop82_web_submissions.json',
    classLog: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_82/KET_QUA_WED L82/auto_update.log'
  },
  // LỚP 91
  '6e9eb572-e54e-4c1b-95d1-e436fb6b1eff': {
    name: 'LỚP 91',
    roomCode: 'M1L5W',
    roomId: '6e9eb572-e54e-4c1b-95d1-e436fb6b1eff',
    renderScript: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_91/KET_QUA_WED L91/render_bang_diem_web_lop91.py',
    scratchJson: 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop91_web_submissions.json',
    classLog: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_91/KET_QUA_WED L91/auto_update.log'
  },
  // LỚP 92
  'ed9306b9-293f-4234-abc2-1c19f2cf9504': {
    name: 'LỚP 92',
    roomCode: 'PDKYE',
    roomId: 'ed9306b9-293f-4234-abc2-1c19f2cf9504',
    renderScript: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_92/KET_QUA_WED L92/render_bang_diem_web_lop92.py',
    scratchJson: 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop92_web_submissions.json',
    classLog: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_92/KET_QUA_WED L92/auto_update.log'
  },
  // LỚP 10
  '46236885-a39f-40de-b86d-b39b00edf1e3': {
    name: 'LỚP 10',
    roomCode: '6JLV3',
    roomId: '46236885-a39f-40de-b86d-b39b00edf1e3',
    renderScript: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_10/KET_QUA _WED 10/render_bang_diem_web_lop10.py',
    scratchJson: 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop10_web_submissions.json',
    classLog: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_10/KET_QUA _WED 10/auto_update.log'
  },
  // LỚP 11
  '166e1bcd-178e-4286-936d-01ff20d71b71': {
    name: 'LỚP 11',
    roomCode: 'XY2YH',
    roomId: '166e1bcd-178e-4286-936d-01ff20d71b71',
    renderScript: 'D:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_11/KÊT_QUA_WED/render_bang_diem_web_lop11.py',
    scratchJson: 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop11_web_submissions.json',
    classLog: 'D:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_11/KÊT_QUA_WED/auto_update.log'
  },
  // LỚP 12
  'e217d194-3957-4ec4-914e-bc14277fccd6': {
    name: 'LỚP 12',
    roomCode: 'WZSVS',
    roomId: 'e217d194-3957-4ec4-914e-bc14277fccd6',
    renderScript: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_12/KET_QUA_WED 12/render_bang_diem_web_lop12.py',
    scratchJson: 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop12_web_submissions.json',
    classLog: 'd:/0_CHAMTHI/CHAMTHI/CHAMTHI/QuanLyChamThi/LOP_12/KET_QUA_WED 12/auto_update.log'
  }
};

let studentMap: Record<string, any> = {};
const debounceTimers: Record<string, NodeJS.Timeout> = {};
const lastSubmissionsHash: Record<string, string> = {};

function log(msg: string, classLogPath?: string) {
  const ts = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const line = `[${ts}] ${msg}`;
  console.log(line);
  
  try {
    fs.appendFileSync(MASTER_LOG, line + '\n', 'utf-8');
    if (classLogPath) {
      fs.appendFileSync(classLogPath, line + '\n', 'utf-8');
    }
  } catch (err) {
    console.error('Error writing log:', err);
  }
}

async function loadStudents() {
  const { data: students, error } = await supabase
    .from('students')
    .select('id, student_code, full_name, status');
  if (error) {
    log(`Lỗi tải danh mục học sinh: ${error.message}`);
    return;
  }
  studentMap = {};
  for (const st of students || []) {
    studentMap[st.id] = st;
  }
  log(`✓ Đã nạp danh mục ${Object.keys(studentMap).length} học sinh vào bộ nhớ đệm.`);
}

async function updateRoom(cfg: RoomConfig, reason: string) {
  log(`⚡ [${cfg.name} - ${cfg.roomCode}] Cập nhật bảng điểm: ${reason}`, cfg.classLog);
  
  try {
    const { data: subs, error } = await supabase
      .from('exam_submissions')
      .select('id, room_id, student_id, score, status, submitted_at, created_at')
      .eq('room_id', cfg.roomId)
      .order('score', { ascending: false });

    if (error) {
      log(`✗ Lỗi tải bài làm [${cfg.name}]: ${error.message}`, cfg.classLog);
      return;
    }

    const enriched = (subs || []).map(s => ({
      ...s,
      student: studentMap[s.student_id] || null
    }));

    // Check hash to avoid redundant re-renders
    const currentHash = JSON.stringify(enriched.map(e => ({ id: e.id, st: e.status, sc: e.score })));
    if (lastSubmissionsHash[cfg.roomId] === currentHash && !reason.includes('Khởi tạo')) {
      return;
    }
    lastSubmissionsHash[cfg.roomId] = currentHash;

    // Write scratch json
    fs.writeFileSync(cfg.scratchJson, JSON.stringify(enriched, null, 2), 'utf-8');

    // Execute python render script
    execFile('python', [cfg.renderScript], (err, stdout, stderr) => {
      if (err) {
        log(`✗ Lỗi re-render [${cfg.name}]: ${err.message}`, cfg.classLog);
      } else {
        const submittedCount = enriched.filter(e => e.status === 'submitted').length;
        const inProgressCount = enriched.filter(e => e.status === 'in_progress').length;
        log(`✓ [${cfg.name}] ĐÃ CẬP NHẬT THÀNH CÔNG BẢNG ĐIỂM! (Đã nộp: ${submittedCount}, Đang làm: ${inProgressCount})`, cfg.classLog);
      }
    });
  } catch (err: any) {
    log(`✗ Ngoại lệ khi cập nhật [${cfg.name}]: ${err.message}`, cfg.classLog);
  }
}

function scheduleRoomUpdate(roomId: string, reason: string) {
  const cfg = ROOM_CONFIGS[roomId];
  if (!cfg) return;

  if (debounceTimers[roomId]) {
    clearTimeout(debounceTimers[roomId]);
  }

  // 1.5s debounce for fast coalescing
  debounceTimers[roomId] = setTimeout(() => {
    updateRoom(cfg, reason);
  }, 1500);
}

async function syncAllRooms(isInitial = false) {
  for (const roomId of Object.keys(ROOM_CONFIGS)) {
    const cfg = ROOM_CONFIGS[roomId];
    await updateRoom(cfg, isInitial ? 'Khởi tạo dịch vụ ban đầu' : 'Đồng bộ định kỳ 30s');
  }
}

async function main() {
  log('========================================================================');
  log('  HỆ THỐNG GIÁM SÁT & TỰ ĐỘNG CẬP NHẬT BẢNG ĐIỂM REALTIME - TOÀN TRƯỜNG');
  log('  Công nghệ: Supabase Postgres Realtime (WebSocket) + Smart Debounce   ');
  log('  Hỗ trợ 9 khối lớp: Lớp 6, 7, 81, 82, 91, 92, 10, 11, 12             ');
  log('========================================================================');

  await loadStudents();

  // Initial sync
  log('Đang đồng bộ dữ liệu ban đầu cho toàn bộ 9 khối lớp...');
  await syncAllRooms(true);

  // Set up Realtime listener on exam_submissions
  const channel = supabase.channel('realtime_all_classes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_submissions' }, (payload) => {
      const row = (payload.new || payload.old) as any;
      const roomId = row?.room_id;
      const cfg = ROOM_CONFIGS[roomId];
      const studentInfo = studentMap[row?.student_id];
      const stName = studentInfo?.full_name || row?.student_id || 'Học sinh';

      let eventType = payload.eventType;
      let reason = '';
      if (eventType === 'INSERT') {
        reason = `Học sinh mới bắt đầu làm bài: ${stName} (Trạng thái: ${row?.status})`;
      } else if (eventType === 'UPDATE') {
        reason = `Cập nhật bài làm: ${stName} (Trạng thái: ${row?.status}, Điểm: ${row?.score})`;
      } else {
        reason = `Thay đổi dữ liệu bài thi (${eventType}): ${stName}`;
      }

      log(`[REALTIME EVENT] ${cfg ? cfg.name : roomId} -> ${reason}`);
      if (roomId) {
        scheduleRoomUpdate(roomId, reason);
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_sessions' }, (payload) => {
      const row = (payload.new || payload.old) as any;
      const roomId = row?.room_id;
      if (roomId && ROOM_CONFIGS[roomId]) {
        scheduleRoomUpdate(roomId, `Học sinh kết nối phòng thi (Session: ${row?.status})`);
      }
    })
    .subscribe((status) => {
      log(`📡 Trạng thái kết nối Supabase Realtime WebSocket: ${status}`);
    });

  // Safety fallback sync every 30 seconds
  setInterval(async () => {
    try {
      for (const roomId of Object.keys(ROOM_CONFIGS)) {
        const cfg = ROOM_CONFIGS[roomId];
        const { data: subs } = await supabase
          .from('exam_submissions')
          .select('id, room_id, student_id, score, status, submitted_at, created_at')
          .eq('room_id', cfg.roomId)
          .order('score', { ascending: false });

        if (subs) {
          const currentHash = JSON.stringify(subs.map(s => ({ id: s.id, st: s.status, sc: s.score })));
          if (lastSubmissionsHash[cfg.roomId] !== currentHash) {
            scheduleRoomUpdate(cfg.roomId, 'Phát hiện thay đổi qua đồng bộ 30s');
          }
        }
      }
    } catch (e: any) {
      log(`Lỗi trong chu kỳ quét 30s: ${e.message}`);
    }
  }, 30000);

  // Reload students cache every 15 minutes
  setInterval(loadStudents, 15 * 60 * 1000);
}

main().catch((err) => {
  log(`Lỗi nghiêm trọng Master Updater: ${err.message}`);
});
