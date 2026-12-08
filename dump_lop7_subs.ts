import { supabase } from './src/lib/supabase';
import * as fs from 'fs';

async function main() {
  const roomId = 'e6e32f7f-0470-440e-a7ad-2732532f7d22';
  
  // 1. Fetch room submissions without large answers blob
  const { data: subs, error: errSubs } = await supabase
    .from('exam_submissions')
    .select('id, room_id, student_id, score, status, submitted_at, created_at')
    .eq('room_id', roomId)
    .order('score', { ascending: false });

  if (errSubs) {
    console.error('Error fetching subs:', errSubs);
    return;
  }

  // 2. Fetch all students lightweight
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

  const outPath = 'C:/Users/Admin/.gemini/antigravity/brain/886e21d4-f3ef-445e-9639-87eae9806ef2/scratch/lop7_web_submissions.json';
  fs.writeFileSync(outPath, JSON.stringify(enriched, null, 2), 'utf-8');
  console.log(`Saved ${enriched.length} enriched submissions to ${outPath}`);
}

main().catch(console.error);
