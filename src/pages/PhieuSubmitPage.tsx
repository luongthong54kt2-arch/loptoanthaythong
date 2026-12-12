import React, { useEffect, useState, useMemo } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import {
  PhieuCollection,
  PhieuSubmission,
  SimpleStudent,
  getCollectionType,
  getCollectionByCode,
  getSubmissionsByCollection,
  imagesToPdfBlob,
  uploadAndSaveSubmission,
  formatBytes,
} from '@/services/phieuCollectionService'
import {
  Camera,
  FileUp,
  CheckCircle2,
  AlertCircle,
  Trash2,
  RefreshCw,
  FileText,
  Upload,
  UserCheck,
  Loader2,
  Eye,
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function PhieuSubmitPage() {
  const { code: paramCode } = useParams<{ code?: string }>()
  const [searchParams] = useSearchParams()
  const shortCode = (paramCode || searchParams.get('nop') || '').trim().toUpperCase()

  const [loading, setLoading] = useState(true)
  const [collection, setCollection] = useState<PhieuCollection | null>(null)
  const [students, setStudents] = useState<SimpleStudent[]>([])
  const [submissions, setSubmissions] = useState<PhieuSubmission[]>([])

  // Học sinh chọn
  const [studentCodeInput, setStudentCodeInput] = useState('')
  const [selectedStudentId, setSelectedStudentId] = useState('')

  // Chế độ nộp: 'images' | 'pdf'
  const [mode, setMode] = useState<'images' | 'pdf'>('images')
  const [imageFiles, setImageFiles] = useState<File[]>([])
  const [imagePreviews, setImagePreviews] = useState<string[]>([])
  const [pdfFile, setPdfFile] = useState<File | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [statusText, setStatusText] = useState('')
  const [submittedResult, setSubmittedResult] = useState<PhieuSubmission | null>(null)

  useEffect(() => {
    if (!shortCode) {
      setLoading(false)
      return
    }
    void loadData()
  }, [shortCode])

  async function loadData() {
    setLoading(true)
    try {
      const col = await getCollectionByCode(shortCode)
      setCollection(col)
      if (col) {
        const isBtvn = getCollectionType(col) === 'btvn'
        const prefix = isBtvn ? 'THU PHIẾU BÀI TẬP VỀ NHÀ' : 'THU PHIẾU THI'
        document.title = col.class_name ? `${prefix} - ${col.class_name}` : prefix
      }
      if (!col) {
        setLoading(false)
        return
      }

      const [enrollRes, stuRes, subs] = await Promise.all([
        supabase.from('enrollments').select('student_id').eq('class_id', col.class_id),
        supabase.from('students').select('*'),
        getSubmissionsByCollection(col.id),
      ])

      const enrolledIds = new Set((enrollRes.data || []).map((e: any) => e.student_id))
      const list = ((stuRes.data || []) as SimpleStudent[])
        .filter((s) => enrolledIds.has(s.id) || s.class_id === col.class_id)
        .sort((a, b) => {
          const na = (a.full_name || a.name || '').trim()
          const nb = (b.full_name || b.name || '').trim()
          return na.localeCompare(nb, 'vi')
        })
      setStudents(list)
      setSubmissions(subs)
    } catch (err: any) {
      toast.error(err?.message || 'Không thể tải thông tin đợt thu phiếu')
    } finally {
      setLoading(false)
    }
  }

  // Tự động khớp Mã HS khi nhập
  useEffect(() => {
    const q = studentCodeInput.trim().toLowerCase()
    if (!q) return
    const matched = students.find((s) => {
      const code = (s.student_code || s.code || '').trim().toLowerCase()
      return code === q
    })
    if (matched) {
      setSelectedStudentId(matched.id)
    }
  }, [studentCodeInput, students])

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  )

  const existingSubmission = useMemo(
    () => submissions.find((s) => s.student_id === selectedStudentId) || null,
    [submissions, selectedStudentId]
  )

  function handleSelectImages(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    const newFiles = [...imageFiles, ...files]
    const newPreviews = [...imagePreviews, ...files.map((f) => URL.createObjectURL(f))]
    setImageFiles(newFiles)
    setImagePreviews(newPreviews)
    e.target.value = ''
  }

  function removeImage(idx: number) {
    URL.revokeObjectURL(imagePreviews[idx])
    setImageFiles((prev) => prev.filter((_, i) => i !== idx))
    setImagePreviews((prev) => prev.filter((_, i) => i !== idx))
  }

  function handleSelectPdf(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Vui lòng chọn đúng định dạng file PDF')
      return
    }
    setPdfFile(file)
    e.target.value = ''
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!collection) return
    if (!collection.is_active) {
      toast.error('Đợt thu phiếu này đã đóng!')
      return
    }
    if (!selectedStudent) {
      toast.error('Vui lòng nhập Mã HS hoặc chọn tên của em!')
      return
    }

    if (mode === 'images' && imageFiles.length === 0) {
      toast.error('Vui lòng chụp hoặc chọn ít nhất 1 ảnh bài làm!')
      return
    }
    if (mode === 'pdf' && !pdfFile) {
      toast.error('Vui lòng chọn file PDF bài làm!')
      return
    }

    setSubmitting(true)
    try {
      let pdfBlob: Blob
      let pageCount = 1

      if (mode === 'images') {
        setStatusText(`Đang nén ${imageFiles.length} ảnh & ghép thành file PDF...`)
        const res = await imagesToPdfBlob(imageFiles)
        pdfBlob = res.blob
        pageCount = res.pageCount
      } else {
        pdfBlob = pdfFile!
        pageCount = 1
      }

      setStatusText('Đang tải file PDF lên hệ thống...')
      const studentName = selectedStudent.full_name || selectedStudent.name || 'Hoc_sinh'
      const studentCode = selectedStudent.student_code || selectedStudent.code || selectedStudent.id

      const saved = await uploadAndSaveSubmission({
        collectionId: collection.id,
        shortCode: collection.short_code,
        studentId: selectedStudent.id,
        studentCode,
        studentName,
        pdfBlob,
        pageCount,
        sourceType: mode,
      })

      setSubmittedResult(saved)
      setSubmissions((prev) => {
        const filtered = prev.filter((s) => s.student_id !== saved.student_id)
        return [saved, ...filtered]
      })
      toast.success(existingSubmission ? 'Đã nộp lại (ghi đè) thành công!' : 'Nộp bài thành công!')
    } catch (err: any) {
      console.error(err)
      toast.error(err?.message || 'Lỗi khi nộp bài, vui lòng thử lại')
    } finally {
      setSubmitting(false)
      setStatusText('')
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
        <Loader2 className="w-10 h-10 text-teal-600 animate-spin" />
        <p className="text-slate-600 font-medium">Đang tải thông tin đợt thu phiếu...</p>
      </div>
    )
  }

  if (!shortCode || !collection) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full text-center space-y-3 border border-slate-200">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="text-xl font-bold text-slate-800">Không tìm thấy đợt thu phiếu</h1>
          <p className="text-sm text-slate-500">
            Mã đường dẫn <span className="font-mono font-bold">{shortCode || '(trống)'}</span> không tồn tại hoặc đã bị xóa.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-sky-50 py-6 px-4">
      <div className="max-w-xl mx-auto space-y-5">
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-sm border border-teal-100 p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-teal-100 text-teal-800">
                {collection.class_name}
              </span>
              {(() => {
                const isBtvn = getCollectionType(collection) === 'btvn'
                return (
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      isBtvn ? 'bg-sky-100 text-sky-800' : 'bg-violet-100 text-violet-800'
                    }`}
                  >
                    {isBtvn ? 'Phiếu BTVN' : 'Phiếu thi'}
                  </span>
                )
              })()}
            </div>
            <span className="text-xs font-mono text-slate-400">Mã: {collection.short_code}</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">{collection.title}</h1>
          {collection.description && (
            <p className="text-sm text-slate-600 mt-1">{collection.description}</p>
          )}
          <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-medium">
            <span className="font-bold">LƯU Ý:</span> Khi chụp xong cắt ảnh góc cạnh thật đẹp rồi gửi vào đường link đúng tên học sinh.
          </div>
          {!collection.is_active && (
            <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Đợt thu phiếu này đã đóng, không thể nộp thêm.
            </div>
          )}
        </div>

        {/* Form nộp bài */}
        {submittedResult ? (
          <div className="bg-white rounded-2xl shadow-sm border border-emerald-200 p-6 text-center space-y-4">
            <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
            <div>
              <h2 className="text-xl font-bold text-slate-900">Nộp bài thành công!</h2>
              <p className="text-sm text-slate-600 mt-1">
                Học sinh: <span className="font-bold text-slate-800">{submittedResult.student_name}</span>
              </p>
              <p className="text-xs text-slate-500 mt-1">
                File: {submittedResult.file_name} ({formatBytes(submittedResult.file_size)})
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <a
                href={submittedResult.file_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition"
              >
                <Eye className="w-4 h-4" />
                Xem file PDF đã nộp
              </a>
              <button
                type="button"
                onClick={() => {
                  setSubmittedResult(null)
                  setImageFiles([])
                  setImagePreviews([])
                  setPdfFile(null)
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200 transition"
              >
                <RefreshCw className="w-4 h-4" />
                Nộp lại (ghi đè)
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-5">
            {/* Bước 1: Chọn học sinh */}
            <div className="space-y-3">
              <label className="block text-sm font-bold text-slate-800">
                1. Nhập Mã HS hoặc chọn tên của em
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={studentCodeInput}
                  onChange={(e) => setStudentCodeInput(e.target.value)}
                  placeholder="Nhập Mã HS (nếu có)..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                />
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                >
                  <option value="">-- Chọn họ và tên --</option>
                  {students.map((st, idx) => {
                    const code = st.student_code || st.code
                    const name = st.full_name || st.name || 'Học sinh'
                    return (
                      <option key={st.id} value={st.id}>
                        {idx + 1}. {name} {code ? `(${code})` : ''}
                      </option>
                    )
                  })}
                </select>
              </div>

              {selectedStudent && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-teal-50 border border-teal-200 text-sm">
                  <div className="flex items-center gap-2 text-teal-900 font-medium">
                    <UserCheck className="w-4 h-4 text-teal-600" />
                    <span>{selectedStudent.full_name || selectedStudent.name}</span>
                  </div>
                  {existingSubmission && (
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                      Đã nộp (nộp lại sẽ ghi đè)
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Bước 2: Chọn cách nộp */}
            <div className="space-y-3">
              <label className="block text-sm font-bold text-slate-800">
                2. Chọn cách nộp bài làm
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMode('images')}
                  className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-sm font-semibold transition ${
                    mode === 'images'
                      ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  Chụp / Chọn ảnh
                </button>
                <button
                  type="button"
                  onClick={() => setMode('pdf')}
                  className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-sm font-semibold transition ${
                    mode === 'pdf'
                      ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <FileUp className="w-4 h-4" />
                  Tải file PDF
                </button>
              </div>

              {mode === 'images' ? (
                <div className="space-y-3">
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-teal-300 rounded-2xl p-6 bg-teal-50/40 hover:bg-teal-50 cursor-pointer transition">
                    <Camera className="w-8 h-8 text-teal-600 mb-2" />
                    <span className="text-sm font-semibold text-teal-800">
                      Bấm để chụp ảnh hoặc chọn nhiều ảnh
                    </span>
                    <span className="text-xs text-slate-500 mt-1">
                      Hệ thống tự nén nhẹ và ghép thành 1 file PDF riêng cho em
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleSelectImages}
                      className="hidden"
                    />
                  </label>

                  {imagePreviews.length > 0 && (
                    <div className="grid grid-cols-3 gap-2.5">
                      {imagePreviews.map((src, idx) => (
                        <div key={idx} className="relative group rounded-xl overflow-hidden border border-slate-200 aspect-[3/4] bg-slate-100">
                          <img src={src} alt={`Trang ${idx + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-bold">
                            Trang {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeImage(idx)}
                            className="absolute top-1.5 right-1.5 p-1 rounded-full bg-rose-600 text-white hover:bg-rose-700 shadow"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-sky-300 rounded-2xl p-6 bg-sky-50/40 hover:bg-sky-50 cursor-pointer transition">
                    <FileText className="w-8 h-8 text-sky-600 mb-2" />
                    <span className="text-sm font-semibold text-sky-800">
                      {pdfFile ? pdfFile.name : 'Bấm để chọn file PDF scan có sẵn'}
                    </span>
                    {pdfFile && (
                      <span className="text-xs text-slate-500 mt-1">{formatBytes(pdfFile.size)}</span>
                    )}
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={handleSelectPdf}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !collection.is_active}
              className="w-full py-3.5 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {statusText || 'Đang xử lý...'}
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  {existingSubmission ? 'Nộp lại bài (Ghi đè)' : 'Nộp bài ngay'}
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
