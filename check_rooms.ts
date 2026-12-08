import { supabase } from './src/lib/supabase';

async function main() {
  console.log("=== CHECK EXAM ROOMS & EXAMS ===");
  const { data: rooms, error: errRooms } = await supabase
    .from('exam_rooms')
    .select('*, exam:exams(*)')
    .order('created_at', { ascending: false })
    .limit(30);

  if (errRooms) {
    console.error('Error rooms:', errRooms);
  } else {
    console.log(`Found ${rooms?.length} rooms:`);
    for (const r of rooms || []) {
      console.log(`- Code: ${r.room_code} | ID: ${r.id} | Title: ${r.title || r.exam?.title} | Grade: ${r.grade || r.exam?.grade} | Status: ${r.status} | Created: ${r.created_at}`);
    }
  }

  console.log("\n=== CHECK CLASSES ===");
  const { data: classes, error: errClasses } = await supabase
    .from('classes')
    .select('*');
  console.log('Classes:', classes);
}

main().catch(console.error);
