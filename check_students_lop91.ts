import { supabase } from './src/lib/supabase';

async function main() {
  const classId = '94530bb8-ba4b-4142-912d-535f57da93f1'; // LỚP 91
  const { data: students, error } = await supabase
    .from('students')
    .select('*')
    .eq('class_id', classId)
    .order('student_code', { ascending: true });

  console.log(`Students with class_id ${classId}:`, students?.length);
  for (const s of students || []) {
    console.log(`${s.student_code} | ${s.full_name} | ${s.id}`);
  }

  // Also check if any student has student_code like HS9% or L91 in name
  const { data: allSt } = await supabase
    .from('students')
    .select('id, student_code, full_name, class_id')
    .or('student_code.ilike.%9%,full_name.ilike.%L91%');

  console.log('\nOther students matching 9/L91:', allSt?.length);
  for (const s of allSt || []) {
    if (s.class_id !== classId) {
      console.log(`Other class (${s.class_id}): ${s.student_code} | ${s.full_name}`);
    }
  }
}

main().catch(console.error);
