import { supabase } from './src/lib/supabase';
import * as fs from 'fs';

async function main() {
  const roomId = '46236885-a39f-40de-b86d-b39b00edf1e3'; // LOP 10: 6JLV3
  const classId = 'e1c44ce0-e1f9-4c94-bfa5-a2231128c5f6'; // LỚP 10
  
  // 1. Fetch room details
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
    title: room?.title || room?.exam?.data?.title || room?.exam?.title
  });

  // 2. Fetch room submissions without large answers blob
  const { data: subs, error: errSubs } = await supabase
    .from('exam_submissions')
    .select('id, room_id, student_id, score, status, submitted_at, created_at')
    .eq('room_id', roomId)
    .order('score', { ascending: false });

  if (errSubs) {
    console.error('Error fetching subs:', errSubs);
    return;
  }

  // 3. Fetch all students lightweight
  const { data: students, error: errSt } = await supabase
    .from('students')
    .select('id, student_code, full_name, status');

  const studentMap: Record<string, any> = {};
  for (const st of students || []) {
    studentMap[st.id] = st;
  }

  // Combine
  const enriched = (subs || []).map(s => ({
    ...s,
    student: studentMap[s.student_id] || null
  }));

  const outPath = 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop10_web_submissions.json';
  fs.writeFileSync(outPath, JSON.stringify(enriched, null, 2), 'utf-8');
  console.log(`Saved ${enriched.length} enriched submissions to ${outPath}`);

  // 4. Also fetch active enrollments for LOP 10
  const { data: enrollments, error: errEn } = await supabase
    .from('enrollments')
    .select('*, student:students(*)')
    .eq('class_id', classId)
    .eq('status', 'active');

  const enOutPath = 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop10_enrollments.json';
  fs.writeFileSync(enOutPath, JSON.stringify(enrollments, null, 2), 'utf-8');
  console.log(`Saved ${enrollments?.length} enrollments to ${enOutPath}`);
}

main().catch(console.error);
