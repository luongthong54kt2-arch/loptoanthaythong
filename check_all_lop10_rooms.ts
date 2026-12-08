import { supabase } from './src/lib/supabase';

async function main() {
  const { data: rooms } = await supabase
    .from('exam_rooms')
    .select('*, exam:exams(*)')
    .order('created_at', { ascending: false });

  console.log('--- ALL ROOMS FOR GRADE 10 / CLASS 10 ---');
  for (const r of rooms || []) {
    const title = r.title || r.exam?.data?.title || r.exam?.title || '';
    if (r.class_id === 'e1c44ce0-e1f9-4c94-bfa5-a2231128c5f6' || title.includes('10')) {
      console.log(`Room: ${r.id} | Code: ${r.code} | ClassID: ${r.class_id} | Status: ${r.status} | Title: ${title} | Created: ${r.created_at}`);
      
      const { count } = await supabase
        .from('exam_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('room_id', r.id);
      console.log(`  -> Submissions count: ${count}`);
    }
  }
}

main().catch(console.error);
