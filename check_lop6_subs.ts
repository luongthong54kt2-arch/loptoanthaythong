import { supabase } from './src/lib/supabase';

async function main() {
  const roomId = '64b20acb-236a-414e-aac8-ce30daf78f8c';
  console.log(`=== CHECK EXAM_SUBMISSIONS FOR ROOM ${roomId} (TOÁN LỚP 6 ĐỀ NĂM) ===`);
  const { data: subs, error: errSubs } = await supabase
    .from('exam_submissions')
    .select('*, student:students(*)')
    .eq('room_id', roomId)
    .order('score', { ascending: false });

  if (errSubs) {
    console.error('Error submissions:', errSubs);
  } else {
    console.log(`Total submissions in room: ${subs?.length}`);
    for (const s of subs || []) {
      const name = s.student?.full_name || s.student_name || 'Không tên';
      const code = s.student?.student_code || s.student_code || '';
      console.log(`- HS: ${name} (${code}) | Score: ${s.score} | Max: ${s.total_score || s.max_score} | Status: ${s.status} | Submitted: ${s.submitted_at || s.created_at}`);
    }
  }

  console.log(`\n=== CHECK ALL SUBMISSIONS FOR ALL GRADE 6 ROOMS ===`);
  const { data: allSubs, error: errAll } = await supabase
    .from('exam_submissions')
    .select('*, room:exam_rooms(id, code, title, exam:exams(title, data))')
    .order('created_at', { ascending: false })
    .limit(50);

  if (allSubs) {
    console.log(`Total recent submissions across all rooms: ${allSubs.length}`);
    for (const s of allSubs) {
      const rTitle = s.room?.exam?.data?.title || s.room?.title || 'Unknown Room';
      const sName = s.student_name || s.full_name || 'No Name';
      console.log(`[${rTitle}] HS: ${sName} | Score: ${s.score} | Time: ${s.submitted_at || s.created_at}`);
    }
  }
}

main().catch(console.error);
