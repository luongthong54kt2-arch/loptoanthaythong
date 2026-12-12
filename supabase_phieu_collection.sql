-- Chạy script này trong Supabase SQL Editor để tạo bảng & bucket cho Hệ thống Thu phiếu PDF & Ảnh chụp

CREATE TABLE IF NOT EXISTS public.phieu_collections (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  short_code text NOT NULL UNIQUE,
  title text NOT NULL,
  class_id text NOT NULL,
  class_name text NOT NULL,
  collection_type text DEFAULT 'thi',
  description text DEFAULT '',
  deadline timestamptz,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- Nếu bảng đã tồn tại từ trước, bổ sung cột phân loại BTVN / Phiếu thi
ALTER TABLE public.phieu_collections
  ADD COLUMN IF NOT EXISTS collection_type text DEFAULT 'thi';

CREATE TABLE IF NOT EXISTS public.phieu_submissions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  collection_id uuid REFERENCES public.phieu_collections(id) ON DELETE CASCADE,
  student_id text NOT NULL,
  student_code text DEFAULT '',
  student_name text NOT NULL,
  file_url text NOT NULL,
  file_path text NOT NULL,
  file_name text NOT NULL,
  file_size bigint DEFAULT 0,
  page_count integer DEFAULT 1,
  source_type text DEFAULT 'images',
  submitted_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(collection_id, student_id)
);

-- Bật RLS nhưng cho phép đọc/ghi công khai (học sinh không cần đăng nhập Supabase Auth)
ALTER TABLE public.phieu_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phieu_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all phieu_collections" ON public.phieu_collections;
CREATE POLICY "Allow all phieu_collections" ON public.phieu_collections FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all phieu_submissions" ON public.phieu_submissions;
CREATE POLICY "Allow all phieu_submissions" ON public.phieu_submissions FOR ALL USING (true) WITH CHECK (true);

-- Tạo Storage Bucket 'phieu-submissions' (Public)
INSERT INTO storage.buckets (id, name, public)
VALUES ('phieu-submissions', 'phieu-submissions', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public Access phieu-submissions" ON storage.objects;
CREATE POLICY "Public Access phieu-submissions"
ON storage.objects FOR ALL
USING (bucket_id = 'phieu-submissions')
WITH CHECK (bucket_id = 'phieu-submissions');
