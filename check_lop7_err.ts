import { supabase } from './src/lib/supabase';

async function main() {
  const roomId = 'e6e32f7f-0470-440e-a7ad-2732532f7d22';
  const { data: subs, error: errSubs } = await supabase
    .from('exam_submissions')
    .select('id, room_id, student_id, score, status, submitted_at, created_at')
    .eq('room_id', roomId);

  console.log('Error:', errSubs);
  console.log('Submissions count in 3CYGD:', subs?.length);
  console.log('Subs:', subs);

  // Check all submissions in exam_submissions table grouped by room_id
  const { data: all } = await supabase
    .from('exam_submissions')
    .select('room_id, score, status');

  const countByRoom: Record<string, number> = {};
  for (const s of all || []) {
    countByRoom[s.room_id] = (countByRoom[s.room_id] || 0) + 1;
  }
  console.log('\nAll submissions count by room_id:', countByRoom);
}

main().catch(console.error);
