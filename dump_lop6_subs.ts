import { supabase } from './src/lib/supabase';
import * as fs from 'fs';

async function main() {
  const { data: room } = await supabase.from('exam_rooms').select('id').eq('code', '0RAAY').single();
  const roomId = room?.id || '433d893a-9152-4900-b9d6-ddf3118ce580';
  const { data: subs, error } = await supabase
    .from('exam_submissions')
    .select('*, student:students(*), room:exam_rooms(*, exam:exams(*))')
    .eq('room_id', roomId)
    .order('score', { ascending: false });

  if (error) {
    console.error('Error:', error);
    return;
  }

  const outPath = 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop6_web_submissions.json';
  fs.writeFileSync(outPath, JSON.stringify(subs, null, 2), 'utf-8');
  console.log(`Saved ${subs.length} submissions to ${outPath}`);
}

main().catch(console.error);
