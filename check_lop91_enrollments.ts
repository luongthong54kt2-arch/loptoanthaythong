import { supabase } from './src/lib/supabase';

async function main() {
  const classId = '94530bb8-ba4b-4142-912d-535f57da93f1'; // LỚP 91
  const { data: enrollments, error: errEn } = await supabase
    .from('enrollments')
    .select('*, student:students(*)')
    .eq('class_id', classId)
    .eq('status', 'active');

  console.log(`Active enrollments in LOP 91: ${enrollments?.length}`);
  for (const en of enrollments || []) {
    const st = en.student;
    console.log(`${st?.student_code} | ${st?.full_name} | ${en.enrollment_date}`);
  }
}

main().catch(console.error);
