import { supabase } from './src/lib/supabase';
import * as fs from 'fs';

async function main() {
  const roomId = 'e6e32f7f-0470-440e-a7ad-2732532f7d22';
  console.log(`=== CHECK ROOM ${roomId} ===`);
  const { data: room, error: errRoom } = await supabase
    .from('exam_rooms')
    .select('*, exam:exams(*)')
    .eq('id', roomId)
    .single();

  console.log('Room:', {
    id: room?.id,
    code: room?.code,
    class_id: room?.class_id,
    status: room?.status,
    created_at: room?.created_at,
    exam_title: room?.exam?.data?.title || room?.exam?.title
  });

  const { data: subs, error: errSubs } = await supabase
    .from('exam_submissions')
    .select('*, student:students(*)')
    .eq('room_id', roomId)
    .order('score', { ascending: false });

  console.log(`Submissions in room ${room?.code || roomId}: ${subs?.length}`);
  for (const s of subs || []) {
    const name = s.student?.full_name || s.student_name || 'No name';
    const code = s.student?.student_code || s.student_code || '';
    console.log(`- HS: ${name} (${code}) | Score: ${s.score} | Status: ${s.status} | Submitted: ${s.submitted_at || s.created_at}`);
  }

  if (subs && subs.length > 0) {
    const outPath = 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop7_web_submissions.json';
    fs.writeFileSync(outPath, JSON.stringify(subs, null, 2), 'utf-8');
    console.log(`Saved ${subs.length} submissions to ${outPath}`);
  }

  // Also check all exam_rooms in DB
  const { data: allRooms } = await supabase.from('exam_rooms').select('id, code, class_id, status, created_at, exam:exams(data, title)');
  console.log('\nAll rooms in DB:');
  for (const r of allRooms || []) {
    console.log(`- Room ID: ${r.id} | Code: ${r.code} | Class: ${r.class_id} | Exam: ${r.exam?.data?.title || r.exam?.title}`);
  }
}

main().catch(console.error);
