import { supabase } from './src/lib/supabase';

console.log("Checking Supabase connection & Realtime...");
const channel = supabase.channel('realtime_test')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_submissions' }, (payload) => {
    console.log("EVENT RECEIVED:", payload.eventType, payload.new);
  })
  .subscribe((status) => {
    console.log("Subscription status:", status);
    if (status === 'SUBSCRIBED') {
      console.log("✓ Realtime is active and ready!");
      setTimeout(() => {
        process.exit(0);
      }, 3000);
    }
  });

setTimeout(() => {
  console.log("Timeout waiting for realtime");
  process.exit(0);
}, 6000);
