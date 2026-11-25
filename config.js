/* Koneksi Supabase untuk situs & admin.
   Isi dari Supabase > Project Settings > API (atau Data API / API Keys).
   Kedua nilai ini AMAN untuk publik (keamanan dijaga Row Level Security di supabase/schema.sql).
   JANGAN pernah menaruh "service_role"/secret key di file ini. */
window.PORTFOLIO_CONFIG = {
  supabaseUrl: 'https://sluswatraaucgdyuwmwm.supabase.co',          // contoh: 'https://abcdefgh.supabase.co'
  supabaseKey: 'sb_publishable_nBB0r74D0CtjKoBWBjtTww_Nzid-VAq',          // publishable key (sb_publishable_...) atau anon key
};
