import { supabase } from './src/lib/supabase';

async function main() {
  console.log("=== ALL L6 STUDENTS IN STUDENTS TABLE ===");
  const { data: students, error } = await supabase
    .from('students')
    .select('*')
    .or('full_name.ilike.L6%,student_code.ilike.HS6%')
    .order('student_code');

  console.log(`Found ${students?.length} L6 students:`);
  for (const s of students || []) {
    console.log(`{ code: "${s.student_code}", name: "${s.full_name}", id: "${s.id}" },`);
  }
}

main().catch(console.error);
