import React, { useEffect, useState, useMemo } from 'react'
import { useDataStore } from '@/store/dataStore'
import {
  PhieuCollection,
  PhieuCollectionType,
  PhieuSubmission,
  SimpleStudent,
  getCollectionType,
  getCollections,
  createCollection,
  toggleCollectionActive,
  deleteCollection,
  getSubmissionsByCollection,
  deleteSubmissionFile,
  cleanupCollectionFiles,
  downloadAllSubmissionsAsZip,
  formatBytes,
} from '@/services/phieuCollectionService'
import {
  Plus,
  Copy,
  Download,
  Trash2,
  Eye,
  CheckCircle2,
  Clock,
  FolderArchive,
  RefreshCw,
  ExternalLink,
  Lock,
  Unlock,
  Loader2,
  X,
  Eraser,
  UserMinus,
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function PhieuCollectionMgmt() {
  const { classes, students: allStudents, enrollments, loadClasses, loadStudents, loadEnrollments, unenroll } = useDataStore()
  const [collections, setCollections] = useState<PhieuCollection[]>([])
  const [selectedId, setSelectedId] = useState<string>('')
  const [submissions, setSubmissions] = useState<PhieuSubmission[]>([])
  const [loading, setLoading] = useState(true)
  const [filterTab, setFilterTab] = useState<'all' | 'submitted' | 'missing'>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | PhieuCollectionType>('all')
  const [classFilter, setClassFilter] = useState<string>('all')

  // Tạo đợt mới
  const [showCreate, setShowCreate] = useState(false)
  const [newClassId, setNewClassId] = useState('')
  const [newType, setNewType] = useState<PhieuCollectionType>('btvn')
  const [newTitle, setNewTitle] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [creating, setCreating] = useState(false)
  const [creatingAll, setCreatingAll] = useState(false)

  // Xem PDF trực tiếp
  const [previewSub, setPreviewSub] = useState<PhieuSubmission | null>(null)

  // Tải ZIP
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null)

  useEffect(() => {
    void loadInitial()
  }, [])

  async function loadInitial() {
    setLoading(true)
    try {
      await Promise.all([loadClasses(), loadStudents(), loadEnrollments()])
      const cols = await getCollections()
      setCollections(cols)
      if (cols.length > 0) {
        setSelectedId(cols[0].id)
      }
    } catch (err: any) {
      toast.error(err?.message || 'Lỗi tải dữ liệu thu phiếu')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (classes.length > 0 && !newClassId) {
      setNewClassId(classes[0].id)
    }
  }, [classes, newClassId])

  const selectedCollection = useMemo(
    () => collections.find((c) => c.id === selectedId) || null,
    [collections, selectedId]
  )

  useEffect(() => {
    if (!selectedCollection) {
      setSubmissions([])
      return
    }
    void loadCollectionDetails(selectedCollection)
  }, [selectedCollection?.id])

  const students = useMemo(() => {
    if (!selectedCollection) return []
    const enrolledIds = new Set(
      enrollments
        .filter((e: any) => e.class_id === selectedCollection.class_id)
        .map((e: any) => e.student_id)
    )
    const list = (allStudents as SimpleStudent[]).filter(
      (s) => enrolledIds.has(s.id) || s.class_id === selectedCollection.class_id
    )
    return [...list].sort((a, b) => {
      const na = (a.full_name || a.name || '').trim()
      const nb = (b.full_name || b.name || '').trim()
      return na.localeCompare(nb, 'vi')
    })
  }, [selectedCollection, allStudents, enrollments])

  async function loadCollectionDetails(col: PhieuCollection) {
    try {
      const subs = await getSubmissionsByCollection(col.id)
      setSubmissions(subs)
    } catch (err: any) {
      toast.error(err?.message || 'Lỗi tải danh sách bài nộp')
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!newClassId || !newTitle.trim()) {
      toast.error('Vui lòng chọn lớp và nhập tên đợt thu phiếu')
      return
    }
    const cls: any = classes.find((c: any) => c.id === newClassId)
    const clsName = cls?.name || cls?.class_name || cls?.title || 'Lớp'
    setCreating(true)
    try {
      const created = await createCollection({
        title: newTitle.trim(),
        class_id: newClassId,
        class_name: clsName,
        collection_type: newType,
        description: newDesc.trim(),
      })
      setCollections((prev) => [created, ...prev])
      setSelectedId(created.id)
      setShowCreate(false)
      setNewTitle('')
      setNewDesc('')
      toast.success(`Đã tạo đợt thu phiếu! Mã link: ?nop=${created.short_code}`)
    } catch (err: any) {
      toast.error(err?.message || 'Không thể tạo đợt thu phiếu')
    } finally {
      setCreating(false)
    }
  }

  function copyLink(shortCode: string) {
    const url = `${window.location.origin}/thi?nop=${shortCode}`
    navigator.clipboard.writeText(url)
    toast.success(`Đã copy link: ${url}`)
  }

  async function handleCreateAllClasses() {
    const activeByClassAndType = new Set(
      collections
        .filter((c) => c.is_active)
        .map((c) => `${c.class_id}__${getCollectionType(c)}`)
    )

    const tasks: Array<{ cls: any; type: PhieuCollectionType }> = []
    for (const cls of classes as any[]) {
      if (!activeByClassAndType.has(`${cls.id}__btvn`)) {
        tasks.push({ cls, type: 'btvn' })
      }
      if (!activeByClassAndType.has(`${cls.id}__thi`)) {
        tasks.push({ cls, type: 'thi' })
      }
    }

    if (tasks.length === 0) {
      toast('Tất cả các lớp đều đã có đủ 2 link (BTVN & Phiếu thi) đang mở!')
      return
    }

    setCreatingAll(true)
    try {
      const createdList: PhieuCollection[] = []
      for (const { cls, type } of tasks) {
        const clsName = cls?.name || cls?.class_name || cls?.title || 'Lớp'
        const isBtvn = type === 'btvn'
        const created = await createCollection({
          title: isBtvn ? `Thu phiếu BTVN - ${clsName}` : `Thu phiếu thi - ${clsName}`,
          class_id: cls.id,
          class_name: clsName,
          collection_type: type,
          description: isBtvn
            ? 'Lưu ý: Khi chụp xong cắt ảnh góc cạnh thật đẹp rồi gửi vào đường link đúng tên học sinh.'
            : 'Lưu ý: Khi chụp xong cắt ảnh góc cạnh thật đẹp rồi gửi vào đường link đúng tên học sinh.',
        })
        createdList.push(created)
      }
      setCollections((prev) => [...createdList, ...prev])
      if (!selectedId && createdList.length > 0) {
        setSelectedId(createdList[0].id)
      }
      toast.success(`Đã tạo ${createdList.length} link thu riêng (BTVN & Phiếu thi) cho các lớp!`)
    } catch (err: any) {
      toast.error(err?.message || 'Lỗi khi tạo link hàng loạt')
    } finally {
      setCreatingAll(false)
    }
  }

  async function handleDownloadZip() {
    if (!selectedCollection) return
    if (submissions.length === 0) {
      toast.error('Chưa có bài nộp nào để tải')
      return
    }
    setZipProgress({ done: 0, total: submissions.length })
    try {
      await downloadAllSubmissionsAsZip(selectedCollection, submissions, students, (done, total) => {
        setZipProgress({ done, total })
      })
      toast.success(`Đã tải xong ${submissions.length} file PDF (.ZIP)!`)
    } catch (err: any) {
      toast.error(err?.message || 'Lỗi khi nén file ZIP')
    } finally {
      setZipProgress(null)
    }
  }

  async function handleCleanup() {
    if (!selectedCollection) return
    if (submissions.length === 0) {
      toast('Không có file nào để dọn')
      return
    }
    if (!confirm(`Xóa toàn bộ ${submissions.length} file PDF đã nộp trong đợt "${selectedCollection.title}" để giải phóng dung lượng?`)) {
      return
    }
    try {
      const count = await cleanupCollectionFiles(selectedCollection.id)
      setSubmissions([])
      toast.success(`Đã dọn sạch ${count} file PDF cũ!`)
    } catch (err: any) {
      toast.error(err?.message || 'Lỗi khi dọn file')
    }
  }

  async function handleDeleteSingle(sub: PhieuSubmission) {
    if (!confirm(`Xóa bài nộp của ${sub.student_name}?`)) return
    try {
      await deleteSubmissionFile(sub)
      setSubmissions((prev) => prev.filter((s) => s.id !== sub.id))
      toast.success('Đã xóa file bài nộp')
    } catch (err: any) {
      toast.error(err?.message || 'Lỗi xóa file')
    }
  }

  async function handleRemoveStudentFromClass(st: SimpleStudent) {
    if (!selectedCollection) return
    const name = st.full_name || st.name || 'học sinh này'
    if (!confirm(`Xóa "${name}" khỏi danh sách lớp ${selectedCollection.class_name}?`)) return
    try {
      await unenroll(selectedCollection.class_id, st.id)
      await loadEnrollments()
      toast.success(`Đã xóa "${name}" khỏi lớp`)
    } catch (err: any) {
      toast.error(err?.message || 'Lỗi khi xóa học sinh khỏi lớp')
    }
  }

  async function handleToggleActive(col: PhieuCollection) {
    try {
      await toggleCollectionActive(col.id, !col.is_active)
      setCollections((prev) =>
        prev.map((c) => (c.id === col.id ? { ...c, is_active: !c.is_active } : c))
      )
      toast.success(!col.is_active ? 'Đã mở lại đợt thu phiếu' : 'Đã đóng đợt thu phiếu')
    } catch (err: any) {
      toast.error(err?.message || 'Lỗi cập nhật trạng thái')
    }
  }

  async function handleDeleteCollection(col: PhieuCollection) {
    if (!confirm(`Xóa hoàn toàn đợt thu "${col.title}" và toàn bộ file bên trong?`)) return
    try {
      await deleteCollection(col.id)
      const rest = collections.filter((c) => c.id !== col.id)
      setCollections(rest)
      setSelectedId(rest[0]?.id || '')
      toast.success('Đã xóa đợt thu phiếu')
    } catch (err: any) {
      toast.error(err?.message || 'Lỗi xóa đợt thu phiếu')
    }
  }

  const filteredCollections = useMemo(() => {
    return collections.filter((col) => {
      if (typeFilter !== 'all' && getCollectionType(col) !== typeFilter) return false
      if (classFilter !== 'all' && col.class_id !== classFilter) return false
      return true
    })
  }, [collections, typeFilter, classFilter])

  useEffect(() => {
    if (filteredCollections.length === 0) {
      if (selectedId) setSelectedId('')
      return
    }
    if (!filteredCollections.some((c) => c.id === selectedId)) {
      setSelectedId(filteredCollections[0].id)
    }
  }, [filteredCollections, selectedId])

  const subMap = useMemo(() => {
    const m = new Map<string, PhieuSubmission>()
    submissions.forEach((s) => m.set(s.student_id, s))
    return m
  }, [submissions])

  const totalSize = useMemo(
    () => submissions.reduce((acc, s) => acc + (s.file_size || 0), 0),
    [submissions]
  )

  const rows = useMemo(() => {
    return students
      .map((st, idx) => ({
        stt: idx + 1,
        student: st,
        submission: subMap.get(st.id) || null,
      }))
      .filter((r) => {
        if (filterTab === 'submitted') return !!r.submission
        if (filterTab === 'missing') return !r.submission
        return true
      })
  }, [students, subMap, filterTab])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Thu phiếu PDF & Ảnh chụp theo lớp</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tạo link ngắn ?nop=... cho học sinh chụp ảnh/tải PDF, theo dõi và tải tất cả về 1 file .ZIP
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCreateAllClasses}
            disabled={creatingAll || classes.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-semibold text-sm shadow-sm transition"
          >
            {creatingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Tạo đủ 2 link (BTVN & Thi) cho tất cả lớp
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Tạo đợt thu phiếu mới
          </button>
        </div>
      </div>

      {/* Modal tạo mới */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Tạo đợt thu phiếu mới</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Chọn lớp</label>
              <select
                value={newClassId}
                onChange={(e) => setNewClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {classes.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.name || c.class_name || c.title || c.id}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Loại phiếu</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewType('btvn')}
                  className={`py-2 px-3 rounded-xl border text-sm font-semibold transition ${
                    newType === 'btvn'
                      ? 'bg-sky-50 border-sky-500 text-sky-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Phiếu BTVN
                </button>
                <button
                  type="button"
                  onClick={() => setNewType('thi')}
                  className={`py-2 px-3 rounded-xl border text-sm font-semibold transition ${
                    newType === 'thi'
                      ? 'bg-violet-50 border-violet-500 text-violet-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Phiếu thi
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Tên đợt thu phiếu</label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="VD: Thu phiếu Tuần 14 - Buổi 02"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Ghi chú cho học sinh (tùy chọn)</label>
              <textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                rows={2}
                placeholder="VD: Chụp rõ nét từng trang, đủ họ tên..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700"
              >
                {creating ? 'Đang tạo...' : 'Tạo đợt thu'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Danh sách đợt thu + Chi tiết */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cột trái: Danh sách đợt thu */}
        <div className="lg:col-span-4 space-y-3">
          {/* Bộ lọc loại phiếu & lớp */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5">
            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl">
              {([
                { key: 'all', label: 'Tất cả' },
                { key: 'btvn', label: 'Phiếu BTVN' },
                { key: 'thi', label: 'Phiếu thi' },
              ] as const).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTypeFilter(t.key)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition ${
                    typeFilter === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-slate-50"
            >
              <option value="all">Tất cả các lớp ({classes.length})</option>
              {classes.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.name || c.class_name || c.title || c.id}
                </option>
              ))}
            </select>
          </div>

          {filteredCollections.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500">
              {collections.length === 0
                ? 'Chưa có đợt thu phiếu nào. Bấm "Tạo đủ 2 link (BTVN & Thi) cho tất cả lớp" để bắt đầu.'
                : 'Không có đợt thu phiếu nào khớp bộ lọc.'}
            </div>
          ) : (
            filteredCollections.map((col) => {
              const colType = getCollectionType(col)
              const isBtvn = colType === 'btvn'
              return (
              <div
                key={col.id}
                onClick={() => setSelectedId(col.id)}
                className={`p-4 rounded-2xl border cursor-pointer transition ${
                  selectedId === col.id
                    ? 'bg-teal-50/70 border-teal-500 shadow-sm'
                    : 'bg-white border-slate-200 hover:border-teal-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-100 text-teal-800">
                      {col.class_name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                        isBtvn ? 'bg-sky-100 text-sky-800' : 'bg-violet-100 text-violet-800'
                      }`}
                    >
                      {isBtvn ? 'Phiếu BTVN' : 'Phiếu thi'}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                      col.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {col.is_active ? 'Đang mở' : 'Đã đóng'}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 text-sm">{col.title}</h3>
                <div className="flex items-center justify-between mt-2 text-xs text-slate-500">
                  <span className="font-mono">?nop={col.short_code}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      copyLink(col.short_code)
                    }}
                    className="inline-flex items-center gap-1 text-teal-700 font-semibold hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy link
                  </button>
                </div>
              </div>
              )
            })
          )}
        </div>

        {/* Cột phải: Chi tiết đợt thu */}
        <div className="lg:col-span-8">
          {!selectedCollection ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-400">
              Chọn một đợt thu phiếu bên trái để xem chi tiết
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
              {/* Top bar */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-bold text-slate-900">{selectedCollection.title}</h2>
                    {(() => {
                      const isBtvn = getCollectionType(selectedCollection) === 'btvn'
                      return (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            isBtvn ? 'bg-sky-100 text-sky-800' : 'bg-violet-100 text-violet-800'
                          }`}
                        >
                          {isBtvn ? 'Phiếu BTVN' : 'Phiếu thi'}
                        </span>
                      )
                    })()}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-slate-500">
                    <span>Lớp: <b>{selectedCollection.class_name}</b></span>
                    <span>•</span>
                    <span>Đã nộp: <b className="text-emerald-600">{submissions.length}/{students.length}</b></span>
                    <span>•</span>
                    <span>Dung lượng: <b>{formatBytes(totalSize)}</b></span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => copyLink(selectedCollection.short_code)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-50 text-teal-700 text-xs font-semibold hover:bg-teal-100"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy link ?nop={selectedCollection.short_code}
                  </button>
                  <a
                    href={`/thi?nop=${selectedCollection.short_code}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Mở trang nộp
                  </a>
                  <button
                    onClick={() => handleToggleActive(selectedCollection)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
                  >
                    {selectedCollection.is_active ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    {selectedCollection.is_active ? 'Đóng thu' : 'Mở lại'}
                  </button>
                  <button
                    onClick={() => handleDeleteCollection(selectedCollection)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold hover:bg-rose-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa đợt
                  </button>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {(['all', 'submitted', 'missing'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setFilterTab(tab)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        filterTab === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {tab === 'all' && `Tất cả (${students.length})`}
                      {tab === 'submitted' && `Đã nộp (${submissions.length})`}
                      {tab === 'missing' && `Chưa nộp (${Math.max(0, students.length - submissions.length)})`}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => loadCollectionDetails(selectedCollection)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Làm mới
                  </button>
                  <button
                    onClick={handleCleanup}
                    disabled={submissions.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 disabled:opacity-50"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    Dọn file cũ
                  </button>
                  <button
                    onClick={handleDownloadZip}
                    disabled={submissions.length === 0 || !!zipProgress}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-xs font-bold shadow-sm transition"
                  >
                    {zipProgress ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Đang nén {zipProgress.done}/{zipProgress.total}...
                      </>
                    ) : (
                      <>
                        <FolderArchive className="w-4 h-4" />
                        📦 Tải tất cả PDF (.ZIP)
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="px-3 py-2.5 w-12">STT</th>
                      <th className="px-3 py-2.5">Mã HS</th>
                      <th className="px-3 py-2.5">Họ và tên</th>
                      <th className="px-3 py-2.5">Trạng thái</th>
                      <th className="px-3 py-2.5">Dung lượng</th>
                      <th className="px-3 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map(({ stt, student, submission }) => {
                      const code = student.student_code || student.code || '—'
                      const name = student.full_name || student.name || 'Học sinh'
                      return (
                        <tr key={student.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5 text-slate-500">{stt}</td>
                          <td className="px-3 py-2.5 font-mono text-xs text-slate-600">{code}</td>
                          <td className="px-3 py-2.5 font-medium text-slate-900">{name}</td>
                          <td className="px-3 py-2.5">
                            {submission ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Đã nộp ({submission.page_count} tr)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-500">
                                <Clock className="w-3.5 h-3.5" />
                                Chưa nộp
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-500">
                            {submission ? formatBytes(submission.file_size) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {submission && (
                                <>
                                  <button
                                    onClick={() => setPreviewSub(submission)}
                                    title="Xem trực tiếp"
                                    className="p-1.5 rounded-lg text-teal-600 hover:bg-teal-50"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  <a
                                    href={submission.file_url}
                                    download={submission.file_name}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="Tải PDF"
                                    className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50"
                                  >
                                    <Download className="w-4 h-4" />
                                  </a>
                                  <button
                                    onClick={() => handleDeleteSingle(submission)}
                                    title="Xóa file bài nộp"
                                    className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
                                  >
                                    <Eraser className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                              <button
                                onClick={() => handleRemoveStudentFromClass(student)}
                                title="Xóa học sinh khỏi lớp"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                              >
                                <UserMinus className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">
                          Không có học sinh nào trong mục này
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal xem trực tiếp PDF */}
      {previewSub && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
              <div>
                <h3 className="font-bold text-slate-900">{previewSub.student_name}</h3>
                <p className="text-xs text-slate-500">
                  {previewSub.file_name} • {formatBytes(previewSub.file_size)}
                </p>
              </div>
              <button
                onClick={() => setPreviewSub(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <iframe
              src={previewSub.file_url}
              title={previewSub.file_name}
              className="w-full flex-1 border-0"
            />
          </div>
        </div>
      )}
    </div>
  )
}
