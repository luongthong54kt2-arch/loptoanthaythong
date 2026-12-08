import { supabase } from './src/lib/supabase';

async function main() {
  console.log('--- ALL CLASSES ---');
  const { data: classes, error: errC } = await supabase.from('classes').select('*');
  if (errC) console.error('Error classes:', errC);
  for (const c of classes || []) {
    console.log(JSON.stringify(c));
  }

  console.log('--- ALL EXAM ROOMS ---');
  const { data: rooms, error: errR } = await supabase
    .from('exam_rooms')
    .select('*, exam:exams(*)')
    .order('created_at', { ascending: false });

  if (errR) console.error('Error rooms:', errR);
  for (const r of rooms || []) {
    const title = r.title || r.exam?.data?.title || r.exam?.title;
    console.log(`Room: ${r.id} | Code: ${r.code} | ClassID: ${r.class_id} | Status: ${r.status} | Title: ${title} | Created: ${r.created_at}`);
  }
}

main().catch(console.error);
