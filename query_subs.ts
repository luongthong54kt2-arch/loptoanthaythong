import { supabase } from './src/lib/supabase';

async function run() {
  const { data: st } = await supabase.from('students').select('*').eq('student_code', 'HSKIMNGAN').single();
  console.log('Kim Ngan:', st);
}

run();
