import { supabase } from '@/lib/supabase'
import { jsPDF } from 'jspdf'
import JSZip from 'jszip'

export type PhieuCollectionType = 'btvn' | 'thi'

export interface PhieuCollection {
  id: string
  short_code: string
  title: string
  class_id: string
  class_name: string
  collection_type?: PhieuCollectionType
  description?: string
  deadline?: string | null
  is_active: boolean
  created_at: string
}

export function getCollectionType(col: Pick<PhieuCollection, 'collection_type' | 'title'>): PhieuCollectionType {
  if (col.collection_type === 'btvn' || col.collection_type === 'thi') {
    return col.collection_type
  }
  const t = (col.title || '').toLowerCase()
  if (t.includes('btvn') || t.includes('bài tập về nhà') || t.includes('bai tap ve nha')) {
    return 'btvn'
  }
  return 'thi'
}

export interface PhieuSubmission {
  id: string
  collection_id: string
  student_id: string
  student_code: string
  student_name: string
  file_url: string
  file_path: string
  file_name: string
  file_size: number
  page_count: number
  source_type: 'images' | 'pdf'
  submitted_at: string
  updated_at: string
}

export interface SimpleStudent {
  id: string
  student_code?: string
  code?: string
  full_name?: string
  name?: string
  class_id?: string
}

const STORAGE_BUCKET = 'phieu-submissions'

export function removeVietnameseTones(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
}

export function sanitizeFileName(name: string): string {
  return removeVietnameseTones(name)
    .replace(/[^a-zA-Z0-9.\-_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
}

export function generateShortCode(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let res = ''
  for (let i = 0; i < length; i++) {
    res += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return res
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

// Nén ảnh nhẹ bằng Canvas trước khi ghép PDF
export async function compressImageToJpeg(
  file: File,
  maxWidth = 1200,
  quality = 0.7
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      let { width, height } = img
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width)
        width = maxWidth
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Không thể khởi tạo Canvas để nén ảnh'))
        return
      }
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      resolve({ dataUrl, width, height })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error(`Không thể đọc ảnh: ${file.name}`))
    }
    img.src = objectUrl
  })
}

// Ghép nhiều ảnh đã nén thành 1 file PDF chuẩn A4
export async function imagesToPdfBlob(files: File[]): Promise<{ blob: Blob; pageCount: number }> {
  if (files.length === 0) throw new Error('Chưa có ảnh nào được chọn')

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  })

  const pageW = pdf.internal.pageSize.getWidth()
  const pageH = pdf.internal.pageSize.getHeight()
  const margin = 6

  for (let i = 0; i < files.length; i++) {
    const { dataUrl, width, height } = await compressImageToJpeg(files[i])
    if (i > 0) pdf.addPage()

    const availW = pageW - margin * 2
    const availH = pageH - margin * 2
    const ratio = Math.min(availW / width, availH / height)
    const drawW = width * ratio
    const drawH = height * ratio
    const x = (pageW - drawW) / 2
    const y = (pageH - drawH) / 2

    pdf.addImage(dataUrl, 'JPEG', x, y, drawW, drawH, undefined, 'FAST')
  }

  const blob = pdf.output('blob')
  return { blob, pageCount: files.length }
}

// --- CRUD ĐỢT THU PHIẾU ---

export async function getCollections(classId?: string): Promise<PhieuCollection[]> {
  let query = supabase
    .from('phieu_collections')
    .select('*')
    .order('created_at', { ascending: false })

  if (classId) {
    query = query.eq('class_id', classId)
  }

  const { data, error } = await query
  if (error) throw error
  return (data || []) as PhieuCollection[]
}

export async function getActiveCollectionsForClass(classId: string): Promise<PhieuCollection[]> {
  const { data, error } = await supabase
    .from('phieu_collections')
    .select('*')
    .eq('class_id', classId)
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data || []) as PhieuCollection[]
}

export async function getCollectionByCode(shortCode: string): Promise<PhieuCollection | null> {
  const { data, error } = await supabase
    .from('phieu_collections')
    .select('*')
    .eq('short_code', shortCode.trim().toUpperCase())
    .maybeSingle()

  if (error) throw error
  return data as PhieuCollection | null
}

export async function createCollection(payload: {
  title: string
  class_id: string
  class_name: string
  collection_type?: PhieuCollectionType
  description?: string
  deadline?: string | null
}): Promise<PhieuCollection> {
  const short_code = generateShortCode(6)
  const baseRow = {
    short_code,
    title: payload.title.trim(),
    class_id: payload.class_id,
    class_name: payload.class_name,
    description: payload.description?.trim() || '',
    deadline: payload.deadline || null,
    is_active: true,
  }

  const rowWithType = payload.collection_type
    ? { ...baseRow, collection_type: payload.collection_type }
    : baseRow

  let { data, error } = await supabase
    .from('phieu_collections')
    .insert(rowWithType)
    .select()
    .single()

  // Fallback nếu DB chưa chạy ALTER TABLE thêm cột collection_type
  if (error && payload.collection_type && String(error.message || '').includes('collection_type')) {
    const retry = await supabase
      .from('phieu_collections')
      .insert(baseRow)
      .select()
      .single()
    data = retry.data
    error = retry.error
  }

  if (error) throw error
  return data as PhieuCollection
}

export async function toggleCollectionActive(id: string, is_active: boolean): Promise<void> {
  const { error } = await supabase
    .from('phieu_collections')
    .update({ is_active })
    .eq('id', id)

  if (error) throw error
}

export async function deleteCollection(id: string): Promise<void> {
  // Xóa file trên storage trước
  await cleanupCollectionFiles(id)
  const { error } = await supabase.from('phieu_collections').delete().eq('id', id)
  if (error) throw error
}

// --- BÀI NỘP HỌC SINH ---

export async function getSubmissionsByCollection(collectionId: string): Promise<PhieuSubmission[]> {
  const { data, error } = await supabase
    .from('phieu_submissions')
    .select('*')
    .eq('collection_id', collectionId)
    .order('updated_at', { ascending: false })

  if (error) throw error
  return (data || []) as PhieuSubmission[]
}

export async function uploadAndSaveSubmission(params: {
  collectionId: string
  shortCode: string
  studentId: string
  studentCode: string
  studentName: string
  pdfBlob: Blob
  pageCount: number
  sourceType: 'images' | 'pdf'
}): Promise<PhieuSubmission> {
  const cleanName = sanitizeFileName(params.studentName)
  const cleanCode = sanitizeFileName(params.studentCode || params.studentId)
  const fileName = `${cleanCode}_${cleanName}.pdf`
  const filePath = `${params.shortCode}/${fileName}`

  // Upload có timeout + tự thử lại (mạng 4G yếu không bị xoay mãi)
  let lastErr: any = null
  let uploaded = false
  for (let attempt = 1; attempt <= 3 && !uploaded; attempt++) {
    try {
      const timeoutMs = 45000 + attempt * 15000
      const res: any = await Promise.race([
        supabase.storage.from(STORAGE_BUCKET).upload(filePath, params.pdfBlob, {
          contentType: 'application/pdf',
          upsert: true, // Ghi đè nếu học sinh nộp lại
        }),
        new Promise((_, rej) =>
          setTimeout(() => rej(new Error('Mạng chậm, tải lên quá thời gian')), timeoutMs)
        ),
      ])
      if (res?.error) throw res.error
      uploaded = true
    } catch (e) {
      lastErr = e
      if (attempt < 3) await new Promise((r) => setTimeout(r, 1500 * attempt))
    }
  }
  if (!uploaded) {
    throw new Error(
      `Không tải được bài lên (${lastErr?.message || 'lỗi mạng'}). Em bật lại Wi-Fi/4G rồi bấm Nộp lại nhé.`
    )
  }

  const { data: urlData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath)
  const fileUrl = `${urlData.publicUrl}?t=${Date.now()}`
  const now = new Date().toISOString()

  // Kiểm tra đã nộp chưa để ghi đè record
  const { data: existing } = await supabase
    .from('phieu_submissions')
    .select('id')
    .eq('collection_id', params.collectionId)
    .eq('student_id', params.studentId)
    .maybeSingle()

  if (existing?.id) {
    const { data, error } = await supabase
      .from('phieu_submissions')
      .update({
        file_url: fileUrl,
        file_path: filePath,
        file_name: fileName,
        file_size: params.pdfBlob.size,
        page_count: params.pageCount,
        source_type: params.sourceType,
        updated_at: now,
      })
      .eq('id', existing.id)
      .select()
      .single()

    if (error) throw error
    return data as PhieuSubmission
  }

  const { data, error } = await supabase
    .from('phieu_submissions')
    .insert({
      collection_id: params.collectionId,
      student_id: params.studentId,
      student_code: params.studentCode,
      student_name: params.studentName,
      file_url: fileUrl,
      file_path: filePath,
      file_name: fileName,
      file_size: params.pdfBlob.size,
      page_count: params.pageCount,
      source_type: params.sourceType,
      submitted_at: now,
      updated_at: now,
    })
    .select()
    .single()

  if (error) throw error
  return data as PhieuSubmission
}

export async function deleteSubmissionFile(sub: PhieuSubmission): Promise<void> {
  if (sub.file_path) {
    await supabase.storage.from(STORAGE_BUCKET).remove([sub.file_path])
  }
  const { error } = await supabase.from('phieu_submissions').delete().eq('id', sub.id)
  if (error) throw error
}

export async function cleanupCollectionFiles(collectionId: string): Promise<number> {
  const subs = await getSubmissionsByCollection(collectionId)
  if (subs.length === 0) return 0

  const paths = subs.map((s) => s.file_path).filter(Boolean)
  if (paths.length > 0) {
    await supabase.storage.from(STORAGE_BUCKET).remove(paths)
  }
  const { error } = await supabase
    .from('phieu_submissions')
    .delete()
    .eq('collection_id', collectionId)

  if (error) throw error
  return subs.length
}

// --- TẢI TẤT CẢ PDF (.ZIP) ---
export async function downloadAllSubmissionsAsZip(
  collection: PhieuCollection,
  submissions: PhieuSubmission[],
  students: SimpleStudent[],
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  if (submissions.length === 0) {
    throw new Error('Chưa có bài nộp nào để tải')
  }

  const zip = new JSZip()
  const sttMap = new Map<string, number>()
  students.forEach((st, idx) => {
    sttMap.set(st.id, idx + 1)
  })

  let done = 0
  for (const sub of submissions) {
    const resp = await fetch(sub.file_url)
    if (!resp.ok) {
      throw new Error(`Không thể tải file của ${sub.student_name}`)
    }
    const blob = await resp.blob()
    const stt = sttMap.get(sub.student_id)
    const sttPrefix = stt ? `${String(stt).padStart(2, '0')}_` : ''
    const cleanName = sanitizeFileName(sub.student_name)
    const cleanCode = sanitizeFileName(sub.student_code || '')
    const zipFileName = `${sttPrefix}${cleanCode ? cleanCode + '_' : ''}${cleanName}.pdf`

    zip.file(zipFileName, blob)
    done++
    onProgress?.(done, submissions.length)
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(zipBlob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${sanitizeFileName(collection.class_name)}_${sanitizeFileName(collection.title)}.zip`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
