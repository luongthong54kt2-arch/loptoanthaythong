import { supabase } from './src/lib/supabase';
import * as fs from 'fs';
import * as path from 'path';

const SCRATCH_DIR = 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch';

const CLASS_TARGETS = [
  { tag: 'lop6',  classId: '9ec38b5e-5f70-4a2e-bd36-6e0f8880f14b', fallbackRoomId: '433d893a-9152-4900-b9d6-ddf3118ce580' },
  { tag: 'lop7',  classId: 'cf9b8010-e3ff-4e52-85ef-9b90a0cfd43f', fallbackRoomId: 'ab2d867f-6140-41c6-8ae7-b099a939445b' },
  { tag: 'lop81', classId: '4a3f2a4d-fe39-45c0-8b10-fd262a242151', fallbackRoomId: 'b9cd8034-f02b-4df0-ba28-b0028960b038' },
  { tag: 'lop82', classId: '0029e865-aa64-4a5f-89b0-b095d93b75b6', fallbackRoomId: 'b2e39e83-8b18-42fc-a388-c1294b328000' },
  { tag: 'lop91', classId: '94530bb8-ba4b-4142-912d-535f57da93f1', fallbackRoomId: '6e9eb572-e54e-4c1b-95d1-e436fb6b1eff' },
  { tag: 'lop92', classId: 'a6f61c3a-c34c-4bfc-9d54-594c2443d884', fallbackRoomId: 'ed9306b9-293f-4234-abc2-1c19f2cf9504' },
  { tag: 'lop10', classId: 'e1c44ce0-e1f9-4c94-bfa5-a2231128c5f6', fallbackRoomId: '46236885-a39f-40de-b86d-b39b00edf1e3' },
  { tag: 'lop11', classId: 'f00e947d-bedc-437b-b271-02d7326d628c', fallbackRoomId: '89c1b91d-c999-4bf4-88f2-7da662c06a9c' },
  { tag: 'lop12', classId: 'ae3d89bd-0280-4119-b884-512284ea05cf', fallbackRoomId: 'e217d194-3957-4ec4-914e-bc14277fccd6' },
];

async function main() {
  fs.mkdirSync(SCRATCH_DIR, { recursive: true });

  const [studentsRes, roomsRes, enrollsRes] = await Promise.all([
    supabase.from('students').select('id, student_code, full_name, status'),
    supabase.from('exam_rooms').select('id, code, class_id, status, created_at, exams(title)').eq('status', 'active').order('created_at', { ascending: false }),
    supabase.from('enrollments').select('id, student_id, class_id, enroll_date, status').eq('status', 'active'),
  ]);

  if (studentsRes.error) throw studentsRes.error;
  if (roomsRes.error) throw roomsRes.error;
  if (enrollsRes.error) throw enrollsRes.error;

  const studentMap: Record<string, any> = {};
  for (const st of studentsRes.data || []) studentMap[st.id] = st;

  const latestRoomByClass: Record<string, any> = {};
  const roomById: Record<string, any> = {};
  for (const r of roomsRes.data || []) {
    roomById[r.id] = r;
    if (r.class_id && !latestRoomByClass[r.class_id]) {
      latestRoomByClass[r.class_id] = r;
    }
  }

  const targetRooms = CLASS_TARGETS.map(t => {
    const r = latestRoomByClass[t.classId] || roomById[t.fallbackRoomId];
    return { ...t, roomId: r?.id || t.fallbackRoomId, roomCode: r?.code || '', examTitle: r?.exams?.title || '' };
  });

  const roomIds = targetRooms.map(t => t.roomId);
  const { data: allSubs, error: subsErr } = await supabase
    .from('exam_submissions')
    .select('id, room_id, student_id, score, status, submitted_at, created_at')
    .in('room_id', roomIds)
    .order('score', { ascending: false });

  if (subsErr) throw subsErr;

  const subsByRoom: Record<string, any[]> = {};
  for (const s of allSubs || []) {
    if (!subsByRoom[s.room_id]) subsByRoom[s.room_id] = [];
    subsByRoom[s.room_id].push({
      ...s,
      student: studentMap[s.student_id] || null,
    });
  }

  const enrollsByClass: Record<string, any[]> = {};
  for (const e of enrollsRes.data || []) {
    if (!enrollsByClass[e.class_id]) enrollsByClass[e.class_id] = [];
    enrollsByClass[e.class_id].push({
      ...e,
      student: studentMap[e.student_id] || null,
    });
  }

  const summary: any[] = [];
  for (const t of targetRooms) {
    const subs = subsByRoom[t.roomId] || [];
    const ens = enrollsByClass[t.classId] || [];

    const subPath = path.join(SCRATCH_DIR, `${t.tag}_web_submissions.json`);
    const enPath = path.join(SCRATCH_DIR, `${t.tag}_enrollments.json`);
    fs.writeFileSync(subPath, JSON.stringify(subs, null, 2), 'utf-8');
    fs.writeFileSync(enPath, JSON.stringify(ens, null, 2), 'utf-8');

    const submitted = subs.filter(x => x.status === 'submitted').length;
    const inProgress = subs.filter(x => x.status === 'in_progress').length;
    summary.push({
      tag: t.tag,
      roomId: t.roomId,
      roomCode: t.roomCode,
      examTitle: t.examTitle,
      totalSubs: subs.length,
      submitted,
      inProgress,
      enrollCount: ens.length,
    });
  }

  fs.writeFileSync(path.join(SCRATCH_DIR, 'all_9_classes_summary.json'), JSON.stringify(summary, null, 2), 'utf-8');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
