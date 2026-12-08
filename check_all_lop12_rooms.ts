import { supabase } from './src/lib/supabase';

async function main() {
  const { data: rooms } = await supabase
    .from('exam_rooms')
    .select('*, exam:exams(*)')
    .order('created_at', { ascending: false });

  console.log('--- ALL ROOMS FOR GRADE 12 / CLASS 12 ---');
  for (const r of rooms || []) {
    const title = r.title || r.exam?.data?.title || r.exam?.title || '';
    if (r.class_id === 'ae3d89bd-0280-4119-b884-512284ea05cf' || title.includes('12')) {
      console.log(`Room: ${r.id} | Code: ${r.code} | ClassID: ${r.class_id} | Status: ${r.status} | Title: ${title} | Created: ${r.created_at}`);
      
      // count submissions
      const { count } = await supabase
        .from('exam_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('room_id', r.id);
      console.log(`  -> Submissions count: ${count}`);
    }
  }
}

main().catch(console.error);
