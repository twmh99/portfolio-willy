-- Pembaruan konten 4 Des 2026 (jalankan sekali di Supabase > SQL Editor)
--  * kalimat utama Beranda yang lebih spesifik
--  * IPK hanya tampil di statistik (dihapus dari paragraf Tentang dan baris info)
--  * gambar pratinjau link 1200x630 (og-image.png)
--  * teks tombol "Download CV" (tombol muncul setelah file CV diunggah di Admin > Profil)
-- Versi sebelumnya otomatis tersimpan di Admin > Riwayat versi.

update public.portfolio_content
set data =
  jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(
    data,
    '{hero,title1}',     '{"en": "Turning ideas into", "id": "Mengubah ide menjadi"}'),
    '{hero,title2}',     '{"en": "digital products", "id": "produk digital"}'),
    '{hero,typewriter}', '{"en": ["for digital banking.", "with thoughtful UI/UX.", "backed by data."], "id": ["untuk perbankan digital.", "dengan UI/UX yang matang.", "berbasis data."]}'),
    '{hero,subtitle}',   '{"en": "Information Systems student at Universitas Atma Jaya Yogyakarta with internship experience at **BCA Digital**. I design and build web apps, dashboards, and user experiences — from research to launch.", "id": "Mahasiswa Sistem Informasi Universitas Atma Jaya Yogyakarta dengan pengalaman magang di **BCA Digital**. Saya merancang dan membangun aplikasi web, dashboard, dan pengalaman pengguna — dari riset hingga peluncuran."}'),
    '{hero,cvLabel}',    '{"en": "Download CV", "id": "Unduh CV"}'),
    '{settings,ogImage}', '"og-image.png"'),
    '{about,paragraphs,0,en}', to_jsonb(replace(coalesce(data #>> '{about,paragraphs,0,en}', ''), ' (GPA 3.72/4.00)', ''))),
    '{about,paragraphs,0,id}', to_jsonb(replace(coalesce(data #>> '{about,paragraphs,0,id}', ''), ' (IPK 3.72/4.00)', ''))),
    '{about,info}', coalesce((
      select jsonb_agg(x)
      from jsonb_array_elements(data #> '{about,info}') as x
      where x->>'id' is distinct from 'gpa' and coalesce(x #>> '{label,en}', '') <> 'GPA'
    ), '[]'::jsonb)),
  updated_at = now(),
  updated_by = 'sql-editor'
where id = 1;

-- Cek hasil:
-- select data->'hero'->'title1', data->'settings'->'ogImage', data->'about'->'info' from public.portfolio_content;
