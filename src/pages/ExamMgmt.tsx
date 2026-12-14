import { useEffect, useMemo, useState } from 'react'
import { FileUp, FileText, Trash2, RefreshCw, Eye, Edit2, Save, X, Settings, Download, BookOpen, Sparkles, Shuffle, Folder, FolderOpen, FolderPlus, Layers, Search, ChevronRight, Archive, ArchiveRestore, CheckCircle2, Clock, CheckSquare, Square } from 'lucide-react'
import { useExamStore } from '@/store/examStore'
import { useAuthStore } from '@/store/authStore'
import {
  buildFolderCatalog,
  CustomExamFolder,
  FOLDER_COLOR_THEMES,
  getExamFolderId,
  isJsonTrue,
  loadCustomFoldersFromUser,
  persistCustomFolders,
  slugifyFolderId,
} from '@/utils/examFolders'
import { parseWordToExam } from '@/services/mathWordParserService'
import { parseTexToExam } from '@/services/texParserService'
import { createDefaultPointsConfig } from '@/services/scoringService'
import { generateSimilarQuestions } from '@/services/geminiService'
import { normalizeQuestionOptions } from '@/services/mergeExamsService'
import { fmt } from '@/lib/helpers'
import { supabase } from '@/lib/supabase'
import Modal from '@/components/Modal'
import MathText from '@/components/MathText' 
import PointsConfigEditor from '@/components/PointsConfigEditor'
import toast from 'react-hot-toast'
import { EX_TEST_DETHI_TEMPLATE } from '@/constants'
import { compileFullTex } from '@/services/api'
import { uploadPdfToSupabase } from '@/services/supabaseService'

export default function ExamMgmt() {
  const { exams, loading, loadExams, createExam, deleteExam, getExamData, updateExamMeta, batchUpdateExamMeta } = useExamStore()
  const { user } = useAuthStore()
  const [uploading, setUploading] = useState(false)
  
  // State cho xem trước
  const [previewData, setPreviewData] = useState<any>(null)
  const [previewing, setPreviewing] = useState<string | null>(null)

  // State cho chỉnh sửa câu hỏi trực tiếp
  const [editingQuestionId, setEditingQuestionId] = useState<string | number | null>(null)
  const [editForm, setEditForm] = useState<any>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  // State cho cấu hình điểm
  const [configExam, setConfigExam] = useState<any>(null)

  // State cho chỉnh sửa tên đề thi
  const [editingExamId, setEditingExamId] = useState<string | null>(null)
  const [editingExamTitle, setEditingExamTitle] = useState<string>('')
  const [savingRename, setSavingRename] = useState(false)

  // State cho downloading file LaTeX
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [generatingSimilarId, setGeneratingSimilarId] = useState<string | null>(null)
  const [generatingPoolId, setGeneratingPoolId] = useState<string | null>(null)

  // State cho phân loại Khối, Thư mục tùy chỉnh, Trạng thái & Chọn hàng loạt
  const [selectedGrade, setSelectedGrade] = useState<number | 'all' | 'others'>('all')
  const [activeFolderTab, setActiveFolderTab] = useState<string>('all')
  const [columnFolders, setColumnFolders] = useState<Record<string | number, string>>({
    6: 'all', 7: 'all', 8: 'all', 9: 'all', 10: 'all', 11: 'all', 12: 'all', others: 'all'
  })
  const [searchTerm, setSearchTerm] = useState('')
  const [targetUploadFolder, setTargetUploadFolder] = useState<string>('GK1')
  const [statusFilter, setStatusFilter] = useState<'active' | 'draft' | 'used' | 'archived' | 'all'>('active')

  // Thư mục tùy chỉnh của giáo viên
  const [customFolders, setCustomFolders] = useState<CustomExamFolder[]>(() => loadCustomFoldersFromUser(null))
  const [folderModalOpen, setFolderModalOpen] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [newFolderDesc, setNewFolderDesc] = useState('')
  const [newFolderColor, setNewFolderColor] = useState('teal')
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null)
  const [editingFolderName, setEditingFolderName] = useState('')
  const [editingFolderDesc, setEditingFolderDesc] = useState('')
  const [editingFolderColor, setEditingFolderColor] = useState('teal')

  // Dữ liệu đối chiếu đề đã sử dụng trong Phòng thi & Khóa học (chỉ đọc)
  const [usageMap, setUsageMap] = useState<Record<string, {
    rooms: { id: string; className: string; status: string; createdAt: string; submissionCount: number }[];
    lessonCount: number;
  }>>({})

  // Chọn nhiều đề để thao tác hàng loạt
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [batchFolder, setBatchFolder] = useState<string>('GK1')
  const [batchBusy, setBatchBusy] = useState(false)

  const generateTexFromQuestions = (title: string, questions: any[]): string => {
    const part1 = (questions || []).filter(q => q.part === 1 || q.type === 'multiple_choice');
    const part2 = (questions || []).filter(q => q.part === 2 || q.type === 'true_false');
    const part3 = (questions || []).filter(q => q.part === 3 || q.type === 'short_answer');
    const other = (questions || []).filter(q => q.part !== 1 && q.part !== 2 && q.part !== 3 && q.type !== 'multiple_choice' && q.type !== 'true_false' && q.type !== 'short_answer');

    let body = '';

    const cleanText = (html: string) => {
      if (!html) return '';
      let tex = html;
      tex = tex.replace(/<strong>([\s\S]*?)<\/strong>/gi, '\\textbf{$1}');
      tex = tex.replace(/<b>([\s\S]*?)<\/b>/gi, '\\textbf{$1}');
      tex = tex.replace(/<em>([\s\S]*?)<\/em>/gi, '\\textit{$1}');
      tex = tex.replace(/<i>([\s\S]*?)<\/i>/gi, '\\textit{$1}');
      tex = tex.replace(/<u>([\s\S]*?)<\/u>/gi, '\\underline{$1}');
      tex = tex.replace(/<br\s*\/?>/gi, '\\\\\n');
      tex = tex.replace(/&nbsp;/gi, '~');
      tex = tex.replace(/<(?:\/?[a-zA-Z][a-zA-Z0-9]*)(?:\s+[^>]*?)?>/g, '');
      return tex.trim();
    };

    if (part1.length > 0) {
      body += `\\textbf{PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.} Học sinh trả lời từ câu 1 đến câu ${part1.length}. Mỗi câu hỏi học sinh chỉ chọn một phương án.\n\\hrule\n\\medskip\n`;
      part1.forEach((q) => {
        body += `\\begin{ex}\n${cleanText(q.text)}\n`;
        if (q.options && q.options.length > 0) {
          body += `\\choice\n`;
          const letters = ['A', 'B', 'C', 'D'];
          q.options.forEach((opt: any, oIdx: number) => {
            const isTrue = opt.isCorrect || opt.letter === q.correctAnswer || (q.correctAnswer === letters[oIdx]);
            body += `{\n  ${isTrue ? '\\True ' : ''}${cleanText(opt.text)}\n}\n`;
          });
        }
        if (q.solution) {
          body += `\\loigiai{${cleanText(q.solution)}}\n`;
        }
        body += `\\end{ex}\n\n`;
      });
    }

    if (part2.length > 0) {
      body += `\\textbf{PHẦN II. Câu trắc nghiệm đúng sai.} Học sinh trả lời từ câu 1 đến câu ${part2.length}. Trong mỗi ý a), b), c), d) ở mỗi câu, học sinh chọn đúng hoặc sai.\n\\hrule\n\\medskip\n`;
      part2.forEach((q) => {
        body += `\\begin{ex}\n${cleanText(q.text)}\n`;
        if (q.options && q.options.length > 0) {
          body += `\\choiceTF[t]\n`;
          q.options.forEach((opt: any) => {
            const isTrue = opt.isCorrect || (q.correctAnswer && q.correctAnswer.split(',').includes(opt.letter));
            body += `{\n  ${isTrue ? '\\True ' : ''}${cleanText(opt.text)}\n}\n`;
          });
        }
        if (q.solution) {
          body += `\\loigiai{${cleanText(q.solution)}}\n`;
        }
        body += `\\end{ex}\n\n`;
      });
    }

    if (part3.length > 0) {
      body += `\\textbf{PHẦN III. Câu trắc nghiệm trả lời ngắn.} Học sinh trả lời từ câu 1 đến câu ${part3.length}.\n\\hrule\n\\medskip\n`;
      part3.forEach((q) => {
        body += `\\begin{ex}\n${cleanText(q.text)}\n`;
        if (q.correctAnswer) {
          body += `\\shortans{${q.correctAnswer}}\n`;
        }
        if (q.solution) {
          body += `\\loigiai{${cleanText(q.solution)}}\n`;
        }
        body += `\\end{ex}\n\n`;
      });
    }

    if (other.length > 0) {
      body += `\\textbf{PHẦN IV. Tự luận.}\n\\hrule\n\\medskip\n`;
      other.forEach((q) => {
        body += `\\begin{ex}\n${cleanText(q.text)}\n`;
        if (q.solution) {
          body += `\\loigiai{${cleanText(q.solution)}}\n`;
        }
        body += `\\end{ex}\n\n`;
      });
    }

    const template = EX_TEST_DETHI_TEMPLATE;
    
    let customizedTemplate = template;
    if (title) {
      customizedTemplate = customizedTemplate.replace(
        /\\textit\{Môn: Toán 12 -- Thời gian: 45 phút\}/g,
        `\\textit{Môn: Toán -- Đề: ${title}}`
      );
    }

    const customParts = customizedTemplate.split('%=== THÊM CÂU HỎI TẠI ĐÂY ===');
    if (customParts.length >= 2) {
      return `${customParts[0]}\n\n${body}\n\n${customParts.slice(1).join('%=== THÊM CÂU HỎI TẠI ĐÂY ===')}`;
    }
    return `${customizedTemplate}\n\n${body}`;
  };

  const handleDownloadTex = async (id: string, title: string) => {
    setDownloadingId(id)
    const toastId = toast.loading('Đang tải dữ liệu để xuất file...')
    try {
      const data = await getExamData(id)
      
      let texContent = ''
      if (data.originalTex && data.originalTex.includes('\\begin{document}')) {
        texContent = data.originalTex
      } else {
        texContent = generateTexFromQuestions(title, data.questions || [])
      }

      // Thay thế tên tác giả và ẩn lời giải
      texContent = texContent
        .replace(/Nguyễn Hữu Phúc/g, 'Lớp toán thầy thông')
        .replace(/Mr\.Phuc\s+Math/g, '')
        .replace(/\\usepackage\s*\[\s*loigiai\s*\]\s*\{\s*ex_test\s*\}/g, '\\usepackage[dethi]{ex_test}')
        .replace(/\\circEX/g, '\\circled')

      const blob = new Blob([texContent], { type: 'text/plain;charset=utf-8' })
      const filename = `${title.replace(/\s+/g, '_')}.tex`
      
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)

      toast.success('Tải file LaTeX thành công!', { id: toastId })
    } catch (e: any) {
      toast.error('Lỗi khi xuất file: ' + e.message, { id: toastId })
    } finally {
      setDownloadingId(null)
    }
  }

  // State cho xem PDF
  const [pdfUrlToView, setPdfUrlToView] = useState<string | null>(null)
  const [compilingId, setCompilingId] = useState<string | null>(null)

  const handleViewPdf = async (exam: any) => {
    // 1. Kiểm tra xem đề thi đã có sẵn file PDF chưa
    if (exam.pdfUrl) {
      setPdfUrlToView(exam.pdfUrl)
      return
    }
    if (exam.pdfDriveUrl) {
      setPdfUrlToView(exam.pdfDriveUrl)
      return
    }

    // 2. Nếu chưa có, hỏi xem thầy/cô có muốn biên dịch LaTeX sang PDF ngay lập tức không
    if (!confirm('Đề thi này chưa có bản xem trước PDF. Hệ thống cần biên dịch LaTeX sang PDF (mất khoảng 5-10s). Tiếp tục?')) {
      return
    }

    setCompilingId(exam.id)
    const toastId = toast.loading('Đang lấy dữ liệu đề thi...')
    try {
      const data = await getExamData(exam.id)
      
      let texContent = ''
      if (data.originalTex && data.originalTex.includes('\\begin{document}')) {
        texContent = data.originalTex
      } else {
        texContent = generateTexFromQuestions(exam.title, data.questions || [])
      }

      // Thay thế tên tác giả và ẩn lời giải
      texContent = texContent
        .replace(/Nguyễn Hữu Phúc/g, 'Lớp toán thầy thông')
        .replace(/Mr\.Phuc\s+Math/g, '')
        .replace(/\\usepackage\s*\[\s*loigiai\s*\]\s*\{\s*ex_test\s*\}/g, '\\usepackage[dethi]{ex_test}')
        .replace(/\\circEX/g, '\\circled')

      toast.loading('Đang biên dịch LaTeX sang PDF...', { id: toastId })
      const compileRes = await compileFullTex({ tex: texContent })
      
      if (!compileRes.ok || !compileRes.base64) {
        throw new Error(compileRes.detail || 'Biên dịch LaTeX thất bại')
      }

      toast.loading('Đang tải file PDF lên hệ thống...', { id: toastId })
      const uploadRes = await uploadPdfToSupabase(compileRes.base64, `${exam.title}.pdf`)
      const fileUrl = uploadRes.fileUrl

      // Lưu link PDF mới vào dữ liệu đề thi trong DB
      const updatedData = {
        ...data,
        pdfUrl: fileUrl
      }
      
      await supabase
        .from('exams')
        .update({ data: updatedData })
        .eq('id', exam.id)

      toast.success('Biên dịch và lưu PDF thành công!', { id: toastId })
      setPdfUrlToView(fileUrl)
      await loadExams() // Refresh danh sách để cập nhật trạng thái pdfUrl
    } catch (e: any) {
      toast.error('Lỗi khi biên dịch PDF: ' + e.message, { id: toastId })
    } finally {
      setCompilingId(null)
    }
  }

  const handleGenerateSimilarExam = async (exam: any) => {
    if (!confirm(`Bạn có chắc muốn tạo đề thi mới TƯƠNG TỰ đề: "${exam.title}" không? (Hệ thống sẽ dùng AI thay đổi các số liệu toán nhưng giữ nguyên độ khó và cấu trúc đề).`)) {
      return
    }

    setGeneratingSimilarId(exam.id)
    const toastId = toast.loading('Đang lấy dữ liệu đề gốc...')
    try {
      const data = await getExamData(exam.id)
      
      toast.loading('AI đang thiết kế và tạo số liệu mới cho đề thi...', { id: toastId })
      const newQuestions = await generateSimilarQuestions(data.questions || [])
      
      const newAnswers: Record<string, any> = {}
      newQuestions.forEach((q: any) => {
        if (q.correctAnswer) {
          newAnswers[q.number] = q.correctAnswer
        }
      })

      // Đồng bộ lại các phần (sections)
      const qMap = new Map(newQuestions.map(q => [q.number, q]))
      const newSections = (data.sections || []).map((s: any) => ({
        ...s,
        questions: (s.questions || []).map((q: any) => qMap.get(q.number) || q)
      }))

      const newExamData = {
        ...data,
        questions: newQuestions,
        answers: newAnswers,
        sections: newSections,
      }

      // Xóa cache PDF và nguyên bản LaTeX cũ vì đây là số liệu mới
      delete newExamData.pdfUrl
      delete newExamData.pdfDriveUrl
      delete newExamData.pdfBase64
      delete newExamData.originalTex

      toast.loading('Đang lưu đề thi mới vào hệ thống...', { id: toastId })
      const newTitle = `${exam.title} - Tương tự`
      await createExam(newExamData, newTitle)

      toast.success(`Đã tạo thành công đề thi tương tự: "${newTitle}"!`, { id: toastId })
      await loadExams()
    } catch (err: any) {
      console.error(err)
      toast.error('Lỗi khi tạo đề tương tự: ' + err.message, { id: toastId })
    } finally {
      setGeneratingSimilarId(null)
    }
  }

  const handleGenerateVariantPool = async (exam: any) => {
    const existingCount = Number(exam.variantCount || 1)
    if (!confirm(`Tạo kho 4 bộ số liệu đổi mới (tổng 5 phiên bản) cho đề "${exam.title}"?\nKhi mở phòng thi bật "Tự động đổi số liệu mỗi lần thi lại", học sinh làm lại sẽ tự động nhận bộ số liệu mới.${existingCount > 1 ? `\n(Đề hiện đang có ${existingCount} bộ số liệu)` : ''}`)) {
      return
    }
    setGeneratingPoolId(exam.id)
    const toastId = toast.loading('Đang tạo kho biến thể đổi số liệu...')
    try {
      const data = await getExamData(exam.id)
      const origQuestions = data.questions || []
      const cleanForAi = origQuestions.map((q: any) => {
        const { variants: _v, images: _imgs, ...rest } = q
        const stripB64 = (s: any) => typeof s === 'string'
          ? s.replace(/<div[^>]*>\s*<img[^>]*data:image\/[^>]*>\s*<\/div>/gi, ' [HINH_MINH_HOA] ')
             .replace(/data:image\/[^;]+;base64,[^"'\s)]+/g, '')
          : s
        return {
          ...rest,
          text: stripB64(q.text),
          solution: stripB64(q.solution),
          options: (q.options || []).map((o: any) => ({ ...o, text: stripB64(o.text) }))
        }
      })

      const newVariantsByIdx: any[][] = origQuestions.map(() => [])
      const totalRounds = 4
      for (let r = 0; r < totalRounds; r++) {
        toast.loading(`AI đang sinh bộ số liệu ${r + 1}/${totalRounds}...`, { id: toastId })
        const generated = await generateSimilarQuestions(cleanForAi)
        origQuestions.forEach((origQ: any, i: number) => {
          const hasImg = (typeof origQ.text === 'string' && origQ.text.includes('data:image/')) || (origQ.images && origQ.images.length > 0)
          const g = generated[i]
          if (g && !hasImg) {
            const norm = normalizeQuestionOptions(g.options ?? origQ.options, origQ.type, g.correctAnswer ?? origQ.correctAnswer)
            newVariantsByIdx[i].push({
              text: g.text || origQ.text,
              options: norm.options,
              correctAnswer: norm.correctAnswer,
              solution: g.solution || origQ.solution,
            })
          }
        })
      }

      const updatedQuestions = origQuestions.map((q: any, i: number) => ({
        ...q,
        variants: newVariantsByIdx[i].length > 0 ? newVariantsByIdx[i] : q.variants,
      }))
      const maxPool = updatedQuestions.reduce((acc: number, q: any) => Math.max(acc, 1 + (q.variants?.length || 0)), 1)
      const updatedData = {
        ...data,
        questions: updatedQuestions,
        variantCount: maxPool,
      }

      const { error } = await supabase.from('exams').update({ data: updatedData }).eq('id', exam.id)
      if (error) throw error
      toast.success(`Đã lưu kho ${maxPool} bộ số liệu đổi mới cho "${exam.title}"!`, { id: toastId })
      await loadExams()
    } catch (err: any) {
      console.error(err)
      toast.error('Lỗi khi tạo kho biến thể: ' + err.message, { id: toastId })
    } finally {
      setGeneratingPoolId(null)
    }
  }

  // Đồng bộ thư mục tùy chỉnh khi user đăng nhập
  useEffect(() => {
    setCustomFolders(loadCustomFoldersFromUser(user))
  }, [user])

  // Danh sách toàn bộ thư mục (4 thư mục kỳ thi + thư mục tùy chỉnh + Khác)
  const FOLDER_DEFS = useMemo(
    () => buildFolderCatalog(customFolders, exams),
    [customFolders, exams]
  )
  const validFolderIds = useMemo(
    () => new Set(FOLDER_DEFS.map((f) => f.id)),
    [FOLDER_DEFS]
  )
  const getFolderMeta = (folderId: string) =>
    FOLDER_DEFS.find((f) => f.id === folderId) || FOLDER_DEFS[FOLDER_DEFS.length - 1]

  // Hàm tự động nhận diện thư mục hoặc lấy thư mục đã được gán
  const getExamFolder = (exam: any): string => getExamFolderId(exam, validFolderIds)

  // Trạng thái sử dụng của một đề thi
  const getExamStatusInfo = (exam: any) => {
    const isArchived = isJsonTrue(exam?.archived)
    const usage = usageMap[exam.id]
    const rooms = usage?.rooms || []
    const lessonCount = usage?.lessonCount || 0
    const isUsedOnline = rooms.length > 0 || lessonCount > 0
    const isUsedOffline = isJsonTrue(exam?.usedOffline)
    const isUsed = isUsedOnline || isUsedOffline
    const status: 'archived' | 'used' | 'draft' = isArchived ? 'archived' : isUsed ? 'used' : 'draft'
    return { isArchived, rooms, lessonCount, isUsedOnline, isUsedOffline, isUsed, status }
  }

  // Chuyển đề thi vào thư mục
  const handleMoveToFolder = async (exam: any, targetFolder: string) => {
    const folderLabel = getFolderMeta(targetFolder).label
    const toastId = toast.loading(`Đang lưu đề vào thư mục ${folderLabel}...`)
    try {
      await updateExamMeta(exam.id, { folder: targetFolder })
      toast.success(`Đã lưu đề vào thư mục ${folderLabel}!`, { id: toastId })
    } catch (err: any) {
      toast.error(`Lỗi chuyển thư mục: ${err.message}`, { id: toastId })
    }
  }

  const handleToggleArchive = async (exam: any) => {
    const nextArchived = !isJsonTrue(exam?.archived)
    const toastId = toast.loading(nextArchived ? 'Đang chuyển vào Kho lưu trữ...' : 'Đang khôi phục đề...')
    try {
      await updateExamMeta(exam.id, { archived: nextArchived })
      toast.success(
        nextArchived ? 'Đã chuyển vào Kho lưu trữ (đề vẫn được giữ nguyên vẹn)!' : 'Đã khôi phục đề về danh sách chính!',
        { id: toastId }
      )
    } catch (err: any) {
      toast.error(`Lỗi cập nhật lưu trữ: ${err.message}`, { id: toastId })
    }
  }

  const handleToggleUsedOffline = async (exam: any) => {
    const nextUsed = !isJsonTrue(exam?.usedOffline)
    const toastId = toast.loading(nextUsed ? 'Đang đánh dấu đã cho thi...' : 'Đang bỏ đánh dấu đã thi...')
    try {
      await updateExamMeta(exam.id, { usedOffline: nextUsed })
      toast.success(nextUsed ? 'Đã đánh dấu: Đã cho thi!' : 'Đã chuyển về: Chưa đưa lên!', { id: toastId })
    } catch (err: any) {
      toast.error(`Lỗi cập nhật trạng thái: ${err.message}`, { id: toastId })
    }
  }

  // Quản lý chọn nhiều đề & thao tác hàng loạt
  const toggleSelectExam = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleBatchMoveFolder = async () => {
    if (selectedIds.length === 0) return
    setBatchBusy(true)
    const folderLabel = getFolderMeta(batchFolder).label
    const toastId = toast.loading(`Đang chuyển ${selectedIds.length} đề vào "${folderLabel}"...`)
    try {
      await batchUpdateExamMeta(selectedIds, { folder: batchFolder })
      toast.success(`Đã chuyển ${selectedIds.length} đề vào "${folderLabel}"!`, { id: toastId })
      setSelectedIds([])
    } catch (err: any) {
      toast.error(`Lỗi chuyển hàng loạt: ${err.message}`, { id: toastId })
    } finally {
      setBatchBusy(false)
    }
  }

  const handleBatchSetArchive = async (archived: boolean) => {
    if (selectedIds.length === 0) return
    setBatchBusy(true)
    const toastId = toast.loading(archived ? `Đang lưu trữ ${selectedIds.length} đề...` : `Đang khôi phục ${selectedIds.length} đề...`)
    try {
      await batchUpdateExamMeta(selectedIds, { archived })
      toast.success(archived ? `Đã lưu trữ ${selectedIds.length} đề!` : `Đã khôi phục ${selectedIds.length} đề!`, { id: toastId })
      setSelectedIds([])
    } catch (err: any) {
      toast.error(`Lỗi thao tác hàng loạt: ${err.message}`, { id: toastId })
    } finally {
      setBatchBusy(false)
    }
  }

  const handleBatchSetUsed = async (usedOffline: boolean) => {
    if (selectedIds.length === 0) return
    setBatchBusy(true)
    const toastId = toast.loading(`Đang cập nhật trạng thái ${selectedIds.length} đề...`)
    try {
      await batchUpdateExamMeta(selectedIds, { usedOffline })
      toast.success(`Đã cập nhật ${selectedIds.length} đề!`, { id: toastId })
      setSelectedIds([])
    } catch (err: any) {
      toast.error(`Lỗi thao tác hàng loạt: ${err.message}`, { id: toastId })
    } finally {
      setBatchBusy(false)
    }
  }

  // Thêm / Sửa / Xóa thư mục tùy chỉnh
  const handleAddCustomFolder = async () => {
    const label = newFolderName.trim()
    if (!label) {
      toast.error('Vui lòng nhập tên thư mục')
      return
    }
    let id = slugifyFolderId(label)
    while (validFolderIds.has(id)) {
      id = `${id}_${Math.floor(Math.random() * 90 + 10)}`
    }
    const next: CustomExamFolder[] = [
      ...customFolders,
      { id, label, fullLabel: newFolderDesc.trim() || 'Thư mục tùy chỉnh', colorKey: newFolderColor },
    ]
    setCustomFolders(next)
    setNewFolderName('')
    setNewFolderDesc('')
    await persistCustomFolders(next)
    toast.success(`Đã tạo thư mục "${label}"!`)
  }

  const handleSaveEditFolder = async () => {
    if (!editingFolderId || !editingFolderName.trim()) {
      toast.error('Tên thư mục không được để trống')
      return
    }
    const next = customFolders.map((f) =>
      f.id === editingFolderId
        ? { ...f, label: editingFolderName.trim(), fullLabel: editingFolderDesc.trim() || 'Thư mục tùy chỉnh', colorKey: editingFolderColor }
        : f
    )
    setCustomFolders(next)
    setEditingFolderId(null)
    await persistCustomFolders(next)
    toast.success('Đã cập nhật thư mục!')
  }

  const handleDeleteCustomFolder = async (folder: CustomExamFolder) => {
    const affectedIds = exams.filter((e) => getExamFolder(e) === folder.id).map((e) => e.id)
    const msg =
      affectedIds.length > 0
        ? `Xóa thư mục "${folder.label}"?\n${affectedIds.length} đề thi bên trong sẽ tự động chuyển về "Khác / BTVN" (KHÔNG bị xóa đề).`
        : `Xóa thư mục "${folder.label}"?`
    if (!confirm(msg)) return

    if (affectedIds.length > 0) {
      await batchUpdateExamMeta(affectedIds, { folder: 'KHAC' })
    }
    const next = customFolders.filter((f) => f.id !== folder.id)
    setCustomFolders(next)
    if (activeFolderTab === folder.id) setActiveFolderTab('all')
    if (targetUploadFolder === folder.id) setTargetUploadFolder('GK1')
    await persistCustomFolders(next)
    toast.success(`Đã xóa thư mục "${folder.label}"`)
  }

  const handleRenameExam = async (id: string) => {
    if (!editingExamTitle.trim()) {
      toast.error('Tên đề thi không được để trống')
      return
    }
    setSavingRename(true)
    const toastId = toast.loading('Đang đổi tên đề thi...')
    try {
      const { error } = await supabase
        .from('exams')
        .update({ title: editingExamTitle.trim() })
        .eq('id', id)

      if (error) throw error

      toast.success('Đổi tên đề thi thành công!', { id: toastId })
      setEditingExamId(null)
      await loadExams()
    } catch (err: any) {
      toast.error('Lỗi khi đổi tên: ' + err.message, { id: toastId })
    } finally {
      setSavingRename(false)
    }
  }

  const loadUsageMap = async () => {
    try {
      const nextMap: Record<string, {
        rooms: { id: string; className: string; status: string; createdAt: string; submissionCount: number }[];
        lessonCount: number;
      }> = {}

      const ensure = (id: string) => {
        if (!nextMap[id]) nextMap[id] = { rooms: [], lessonCount: 0 }
        return nextMap[id]
      }

      const [roomsRes, lessonsRes] = await Promise.all([
        supabase
          .from('exam_rooms')
          .select('id, exam_id, status, created_at, classes(class_name), exam_submissions(id)')
          .order('created_at', { ascending: false }),
        supabase
          .from('lessons')
          .select('id, exam_id, exam_ids'),
      ])

      if (!roomsRes.error && Array.isArray(roomsRes.data)) {
        roomsRes.data.forEach((r: any) => {
          if (!r?.exam_id) return
          ensure(r.exam_id).rooms.push({
            id: r.id,
            className: r.classes?.class_name || 'Chưa rõ lớp',
            status: r.status || 'waiting',
            createdAt: r.created_at,
            submissionCount: Array.isArray(r.exam_submissions) ? r.exam_submissions.length : 0,
          })
        })
      }

      if (!lessonsRes.error && Array.isArray(lessonsRes.data)) {
        lessonsRes.data.forEach((ls: any) => {
          const ids = new Set<string>()
          if (ls?.exam_id) ids.add(ls.exam_id)
          if (Array.isArray(ls?.exam_ids)) {
            ls.exam_ids.forEach((id: any) => { if (id) ids.add(id) })
          }
          ids.forEach((id) => {
            ensure(id).lessonCount += 1
          })
        })
      }

      setUsageMap(nextMap)
    } catch (err) {
      console.warn('Không tải được lịch sử sử dụng đề:', err)
    }
  }

  useEffect(() => {
    void loadExams()
    void loadUsageMap()
  }, [loadExams])

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)
    const toastId = toast.loading('Đang phân tích file Word...')
    
    try {
      const examData = await parseWordToExam(file)
      
      // Tự động tạo cấu hình điểm mặc định
      examData.pointsConfig = createDefaultPointsConfig(examData.questions)
      examData.folder = targetUploadFolder

      toast.loading('Đang lưu lên Supabase...', { id: toastId })
      const title = file.name.replace(/\.docx$/i, '')
      await createExam(examData, title)

      toast.success('Tải đề thi thành công!', { id: toastId })
    } catch (error: any) {
      toast.error(`Lỗi: ${error.message || 'Không thể đọc file Word'}`, { id: toastId })
    } finally {
      setUploading(false)
      if (e.target) e.target.value = '' 
    }
  }

  const handleTexUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)
    const toastId = toast.loading('Đang khởi động tiến trình đọc LaTeX...')
    
    try {
      const fileText = await file.text()
      const examData = await parseTexToExam(file, (msg) => {
        toast.loading(msg, { id: toastId })
      })
      
      // Tự động tạo cấu hình điểm mặc định
      examData.pointsConfig = createDefaultPointsConfig(examData.questions)
      examData.originalTex = fileText
      examData.folder = targetUploadFolder

      toast.loading('Đang lưu lên Supabase...', { id: toastId })
      const title = file.name.replace(/\.tex$/i, '')
      await createExam(examData, title)

      toast.success('Tải đề thi LaTeX thành công!', { id: toastId })
    } catch (error: any) {
      toast.error(`Lỗi: ${error.message || 'Không thể đọc file LaTeX'}`, { id: toastId })
    } finally {
      setUploading(false)
      if (e.target) e.target.value = '' 
    }
  }

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`Bạn có chắc muốn xóa đề: ${title}?`)) return
    try {
      await deleteExam(id)
      setSelectedIds((prev) => prev.filter((x) => x !== id))
      toast.success('Đã xóa đề thi')
    } catch (e) {
      toast.error('Lỗi khi xóa')
    }
  }

  const handlePreview = async (id: string, title: string) => {
    setPreviewing(id)
    const toastId = toast.loading('Đang tải dữ liệu đề thi...')
    try {
      const data = await getExamData(id)
      setPreviewData({ id, title, ...data })
      toast.success('Tải thành công', { id: toastId })
    } catch (e) {
      toast.error('Lỗi tải đề thi', { id: toastId })
    } finally {
      setPreviewing(null)
    }
  }

  const handleOpenConfig = async (id: string, title: string) => {
    const toastId = toast.loading('Đang tải cấu hình...')
    try {
      const data = await getExamData(id)
      const config = data.pointsConfig || createDefaultPointsConfig(data.questions || [])
      setConfigExam({ id, title, data, config })
      toast.success('Đã tải', { id: toastId })
    } catch (e) {
      toast.error('Lỗi tải cấu hình', { id: toastId })
    }
  }

  const startEditing = (q: any) => {
    setEditingQuestionId(q.number)
    setEditForm(JSON.parse(JSON.stringify(q)))
  }

  const saveQuestionEdit = async () => {
    if (!editForm) return
    setSavingEdit(true)
    const toastId = toast.loading('Đang lưu thay đổi...')

    try {
      const updatedQuestions = previewData.questions.map((q: any) => {
        if (q.number === editForm.number) return editForm
        return q
      })

      const updatedAnswers = { ...(previewData.answers || {}) }
      if (editForm.correctAnswer) {
        updatedAnswers[editForm.number] = editForm.correctAnswer
      } else {
        delete updatedAnswers[editForm.number]
      }

      const newExamPayload = {
        ...previewData,
        questions: updatedQuestions,
        answers: updatedAnswers,
      }
      delete newExamPayload.pdfUrl
      delete newExamPayload.pdfDriveUrl
      delete newExamPayload.pdfBase64

      const { error } = await supabase
        .from('exams')
        .update({ data: newExamPayload })
        .eq('id', previewData.id)

      if (error) throw error

      setPreviewData((prev: any) => {
        const next = {
          ...prev,
          questions: updatedQuestions,
          answers: updatedAnswers
        }
        delete next.pdfUrl
        delete next.pdfDriveUrl
        delete next.pdfBase64
        return next
      })
      
      setEditingQuestionId(null)
      setEditForm(null)
      await loadExams() // Refresh list state to reflect PDF cache deletion
      toast.success('Đã cập nhật câu hỏi thành công!', { id: toastId })
    } catch (err: any) {
      toast.error('Lỗi khi lưu câu hỏi: ' + err.message, { id: toastId })
    } finally {
      setSavingEdit(false)
    }
  }

  const getExamGrade = (title: string) => {
    const t = (title || '').toLowerCase().replace(/_/g, ' ')
    if (t.includes('lớp 12') || t.includes('khối 12') || t.includes('toán 12') || t.includes('toan 12') || t.includes('khối mười hai') || /\b(khối\s+)?12\b/.test(t)) return 12
    if (t.includes('lớp 11') || t.includes('khối 11') || t.includes('toán 11') || t.includes('toan 11') || t.includes('khối mười một') || /\b(khối\s+)?11\b/.test(t)) return 11
    if (t.includes('lớp 10') || t.includes('khối 10') || t.includes('toán 10') || t.includes('toan 10') || t.includes('khối mười') || /\b(khối\s+)?10\b/.test(t)) return 10
    if (t.includes('lớp 6') || t.includes('khối 6') || t.includes('toán 6') || t.includes('toan 6') || t.includes('khối sáu') || /\b(khối\s+)?6\b/.test(t)) return 6
    if (t.includes('lớp 7') || t.includes('khối 7') || t.includes('toán 7') || t.includes('toan 7') || t.includes('khối bảy') || /\b(khối\s+)?7\b/.test(t)) return 7
    if (t.includes('lớp 8') || t.includes('khối 8') || t.includes('toán 8') || t.includes('toan 8') || t.includes('khối tám') || /\b(khối\s+)?8\b/.test(t)) return 8
    if (t.includes('lớp 9') || t.includes('khối 9') || t.includes('toán 9') || t.includes('toan 9') || t.includes('khối chín') || /\b(khối\s+)?9\b/.test(t)) return 9
    return null
  }

  const grades = [6, 7, 8, 9, 10, 11, 12]

  const matchesStatusFilter = (exam: any, filter = statusFilter) => {
    const info = getExamStatusInfo(exam)
    if (filter === 'active') return !info.isArchived
    if (filter === 'draft') return info.status === 'draft'
    if (filter === 'used') return info.status === 'used'
    if (filter === 'archived') return info.isArchived
    return true
  }

  const statusCounts = useMemo(() => {
    let active = 0
    let draft = 0
    let used = 0
    let archived = 0
    exams.forEach((e) => {
      const info = getExamStatusInfo(e)
      if (info.isArchived) {
        archived += 1
      } else {
        active += 1
        if (info.isUsed) used += 1
        else draft += 1
      }
    })
    return { active, draft, used, archived, all: exams.length }
  }, [exams, usageMap])

  const statusFilteredExams = useMemo(
    () => exams.filter((e) => matchesStatusFilter(e)),
    [exams, statusFilter, usageMap]
  )

  const examsByGrade: Record<number | string, typeof exams> = {
    6: statusFilteredExams.filter(e => getExamGrade(e.title) === 6),
    7: statusFilteredExams.filter(e => getExamGrade(e.title) === 7),
    8: statusFilteredExams.filter(e => getExamGrade(e.title) === 8),
    9: statusFilteredExams.filter(e => getExamGrade(e.title) === 9),
    10: statusFilteredExams.filter(e => getExamGrade(e.title) === 10),
    11: statusFilteredExams.filter(e => getExamGrade(e.title) === 11),
    12: statusFilteredExams.filter(e => getExamGrade(e.title) === 12),
    others: statusFilteredExams.filter(e => {
      const g = getExamGrade(e.title)
      return g === null
    })
  }

  let globalQuestionNumber = 1

  // Thẻ hiển thị một đề thi (Exam Card) có gắn nhãn Thư mục, Trạng thái & Chọn hàng loạt
  const renderExamCard = (exam: any) => {
    const folder = getExamFolder(exam)
    const folderInfo = getFolderMeta(folder)
    const statusInfo = getExamStatusInfo(exam)
    const isSelected = selectedIds.includes(exam.id)

    const roomTooltip =
      statusInfo.rooms.length > 0
        ? `Đã mở ${statusInfo.rooms.length} phòng thi: ${statusInfo.rooms
            .slice(0, 4)
            .map((r) => `${r.className} (${r.submissionCount} bài)`)
            .join(', ')}`
        : ''

    return (
      <div 
        key={exam.id} 
        className={`bg-white p-3.5 rounded-xl border transition-all duration-200 group flex flex-col justify-between ${
          isSelected
            ? 'border-teal-500 ring-2 ring-teal-500/20 bg-teal-50/20 shadow-sm'
            : statusInfo.isArchived
            ? 'border-slate-200 bg-slate-50/40 opacity-85 hover:opacity-100 hover:border-slate-300'
            : 'border-gray-150 hover:border-teal-300 hover:shadow-md'
        }`}
      >
        <div>
          {editingExamId === exam.id ? (
            <div className="flex gap-1 items-center mb-1.5">
              <input 
                type="text" 
                value={editingExamTitle} 
                onChange={(e) => setEditingExamTitle(e.target.value)} 
                className="w-full border border-teal-300 rounded px-2 py-1 text-xs font-bold text-teal-800 focus:outline-none focus:ring-1 focus:ring-teal-500 bg-teal-50/50"
                autoFocus
                disabled={savingRename}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter') {
                    await handleRenameExam(exam.id)
                  } else if (e.key === 'Escape') {
                    setEditingExamId(null)
                  }
                }}
              />
              <button 
                onClick={() => handleRenameExam(exam.id)}
                disabled={savingRename}
                className="p-1 text-emerald-600 hover:bg-emerald-50 rounded flex-shrink-0"
                title="Lưu"
              >
                <Save className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={() => setEditingExamId(null)}
                disabled={savingRename}
                className="p-1 text-gray-500 hover:bg-gray-50 rounded flex-shrink-0"
                title="Hủy"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-1.5 group/title mb-1.5">
              <button
                type="button"
                onClick={() => toggleSelectExam(exam.id)}
                className={`mt-0.5 flex-shrink-0 transition-opacity ${
                  isSelected || selectedIds.length > 0
                    ? 'opacity-100 text-teal-600'
                    : 'opacity-40 group-hover:opacity-100 text-slate-400 hover:text-teal-600'
                }`}
                title={isSelected ? 'Bỏ chọn đề này' : 'Chọn để chuyển thư mục / lưu trữ hàng loạt'}
              >
                {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
              </button>
              <h4 className="font-bold text-slate-800 text-sm leading-snug line-clamp-2 flex-1" title={exam.title}>
                {exam.title}
              </h4>
              <button 
                onClick={() => { setEditingExamId(exam.id); setEditingExamTitle(exam.title); }}
                className="p-0.5 text-gray-400 hover:text-teal-600 rounded opacity-0 group-hover/title:opacity-100 transition-opacity flex-shrink-0"
                title="Đổi tên đề"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Nhãn Trạng thái sử dụng + Bộ biến thể */}
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            {statusInfo.isArchived ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-200/80 text-slate-700 border border-slate-300">
                <Archive className="w-3 h-3" /> Lưu trữ
              </span>
            ) : statusInfo.rooms.length > 0 ? (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200"
                title={roomTooltip}
              >
                <CheckCircle2 className="w-3 h-3" /> Đã thi · {statusInfo.rooms.length} phòng
              </span>
            ) : statusInfo.lessonCount > 0 ? (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200"
                title={`Đã gắn vào ${statusInfo.lessonCount} bài giảng trong Khóa học`}
              >
                <CheckCircle2 className="w-3 h-3" /> Bài giảng ({statusInfo.lessonCount})
              </span>
            ) : statusInfo.isUsedOffline ? (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200"
                title="Đã đánh dấu là đã cho thi"
              >
                <CheckCircle2 className="w-3 h-3" /> Đã cho thi
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200"
                title="Đề mới, chưa mở phòng thi hoặc gắn bài giảng"
              >
                <Clock className="w-3 h-3" /> Chưa đưa lên
              </span>
            )}

            {Number(exam.variantCount) > 1 && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200" title="Số bộ số liệu đổi mới khi học sinh thi lại">
                🎲 {exam.variantCount} bộ số
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-1.5 text-[11px] text-gray-400 mb-2">
            <span className="truncate">{fmt(new Date(exam.created_at), 'dd/MM/yyyy HH:mm')}</span>
            
            {/* Dropdown chuyển nhanh thư mục */}
            <select
              value={folder}
              onChange={(e) => handleMoveToFolder(exam, e.target.value)}
              className={`max-w-[140px] text-[10.5px] font-bold px-2 py-0.5 rounded-md border ${folderInfo.badge} outline-none cursor-pointer transition-colors shadow-2xs hover:opacity-90`}
              title="Bấm để chuyển thư mục"
            >
              {FOLDER_DEFS.map((f) => (
                <option key={f.id} value={f.id}>
                  📁 {f.label}{f.isDefault ? ` (${f.fullLabel})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
        
        {/* Thanh nút công cụ hành động */}
        <div className="flex items-center justify-between gap-1 pt-2 border-t border-gray-100">
          {/* Nhóm trạng thái nhanh: Đánh dấu đã thi / Lưu trữ */}
          <div className="flex items-center gap-1">
            {!statusInfo.isUsedOnline && !statusInfo.isArchived && (
              <button
                onClick={() => handleToggleUsedOffline(exam)}
                className={`p-1 rounded transition-colors ${
                  statusInfo.isUsedOffline
                    ? 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100'
                    : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                }`}
                title={statusInfo.isUsedOffline ? 'Chuyển lại: Chưa đưa lên' : 'Đánh dấu: Đã cho thi (thi giấy/trên lớp)'}
              >
                <CheckCircle2 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => handleToggleArchive(exam)}
              className={`p-1 rounded transition-colors ${
                statusInfo.isArchived
                  ? 'text-teal-600 bg-teal-50 hover:bg-teal-100'
                  : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
              }`}
              title={statusInfo.isArchived ? 'Khôi phục từ Kho lưu trữ' : 'Cất vào Kho lưu trữ (để bảng chính gọn hơn)'}
            >
              {statusInfo.isArchived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
            </button>
          </div>

          {/* Nhóm thao tác đề */}
          <div className="flex justify-end gap-1">
            <button 
              onClick={() => handleViewPdf(exam)}
              disabled={compilingId === exam.id}
              className="p-1 text-rose-500 hover:bg-rose-50 rounded transition-colors"
              title="Đọc PDF"
            >
              {compilingId === exam.id ? <RefreshCw className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
            </button>
            <button 
              onClick={() => handleDownloadTex(exam.id, exam.title)}
              disabled={downloadingId === exam.id}
              className="p-1 text-teal-600 hover:bg-teal-50 rounded transition-colors"
              title="Tải file LaTeX (.tex)"
            >
              {downloadingId === exam.id ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            </button>
            <button 
              onClick={() => handleGenerateSimilarExam(exam)}
              disabled={generatingSimilarId === exam.id}
              className="p-1 text-purple-600 hover:bg-purple-50 rounded transition-colors"
              title="Tạo đề tương tự (AI)"
            >
              {generatingSimilarId === exam.id ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            </button>
            <button 
              onClick={() => handleGenerateVariantPool(exam)}
              disabled={generatingPoolId === exam.id}
              className="p-1 text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
              title="Tạo kho biến thể đổi số liệu (AI)"
            >
              {generatingPoolId === exam.id ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Shuffle className="w-4 h-4" />}
            </button>
            <button 
              onClick={() => handleOpenConfig(exam.id, exam.title)}
              className="p-1 text-orange-500 hover:bg-orange-50 rounded transition-colors"
              title="Cấu hình điểm"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button 
              onClick={() => handlePreview(exam.id, exam.title)}
              disabled={previewing === exam.id}
              className="p-1 text-blue-500 hover:bg-blue-50 rounded transition-colors"
              title="Xem trước & Chỉnh sửa"
            >
              {previewing === exam.id ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
            </button>
            <button 
              onClick={() => handleDelete(exam.id, exam.title)}
              className="p-1 text-red-500 hover:bg-red-50 rounded transition-colors"
              title="Xóa đề thi"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Lọc đề thi theo tìm kiếm
  const filterBySearch = (list: any[]) => {
    if (!searchTerm.trim()) return list
    const q = searchTerm.toLowerCase().trim()
    return list.filter(e => (e.title || '').toLowerCase().includes(q))
  }

  const visibleExamIds = useMemo(
    () => filterBySearch(statusFilteredExams).map((e) => e.id),
    [statusFilteredExams, searchTerm]
  )

  return (
    <div className="space-y-5">
      {/* 1. Header Trang & Thanh công cụ Tải lên */}
      <div className="page-header flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <h1 className="section-title flex items-center gap-2.5 text-2xl font-extrabold text-slate-800">
            <FileText className="w-7 h-7 text-teal-600" /> Ngân hàng đề thi
          </h1>
          <p className="text-gray-500 text-xs mt-1">
            Phân loại theo Khối lớp, thư mục tùy chỉnh & trạng thái (<span className="font-bold text-amber-600">Chưa đưa lên</span> / <span className="font-bold text-emerald-600">Đã cho thi</span> / <span className="font-bold text-slate-600">Lưu trữ</span>)
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          {/* Ô tìm kiếm đề */}
          <div className="relative flex-1 sm:w-52">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input 
              type="text" 
              placeholder="Tìm kiếm đề thi..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-7 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all"
            />
            {searchTerm && (
              <button 
                onClick={() => setSearchTerm('')} 
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>

          {/* Nút mở Quản lý thư mục tùy chỉnh */}
          <button
            type="button"
            onClick={() => setFolderModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border border-teal-200 bg-teal-50/70 text-teal-800 hover:bg-teal-100 transition-colors shadow-2xs"
            title="Tạo mới, đổi tên hoặc xóa thư mục"
          >
            <FolderPlus className="w-4 h-4 text-teal-600" />
            <span>Quản lý thư mục</span>
            {customFolders.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-teal-600 text-white text-[10px]">
                +{customFolders.length}
              </span>
            )}
          </button>

          {/* Chọn thư mục mục tiêu khi tải lên */}
          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200 text-xs">
            <Folder className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
            <span className="text-[11px] font-semibold text-gray-500">Lưu vào:</span>
            <select
              value={targetUploadFolder}
              onChange={(e) => setTargetUploadFolder(e.target.value)}
              className="bg-white border border-teal-200 text-teal-800 font-bold rounded-lg px-2 py-1 text-xs outline-none cursor-pointer shadow-2xs max-w-[130px]"
            >
              {FOLDER_DEFS.map((f) => (
                <option key={f.id} value={f.id}>
                  📁 {f.label}
                </option>
              ))}
            </select>
          </div>

          {/* Nút tải file Word / TeX */}
          <div className="flex gap-2">
            <label className={`btn-teal flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl cursor-pointer shadow-xs transition-all ${uploading ? 'opacity-70 pointer-events-none' : ''}`}>
              {uploading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
              {uploading ? 'Đang đọc...' : 'Tải Word'}
              <input type="file" accept=".docx" className="hidden" onChange={handleFileUpload} disabled={uploading} />
            </label>
            <label 
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white rounded-xl cursor-pointer shadow-xs transition-all hover:opacity-95 ${uploading ? 'opacity-70 pointer-events-none' : ''}`}
              style={{ background: 'linear-gradient(135deg, #6d28d9, #7c3aed)' }}
            >
              {uploading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
              {uploading ? 'Đang đọc...' : 'Tải LaTeX'}
              <input type="file" accept=".tex" className="hidden" onChange={handleTexUpload} disabled={uploading} />
            </label>
          </div>
        </div>
      </div>

      {/* 2. Thanh Lọc Trạng Thái Sử Dụng & Thao tác nhanh */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-1.5">Trạng thái:</span>
          {[
            { id: 'active' as const, label: 'Đang dùng (Gọn)', count: statusCounts.active, activeCls: 'bg-teal-700 text-white shadow-xs', idleCls: 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200' },
            { id: 'draft' as const, label: '🆕 Chưa đưa lên', count: statusCounts.draft, activeCls: 'bg-amber-600 text-white shadow-xs', idleCls: 'bg-amber-50/70 text-amber-800 hover:bg-amber-100 border border-amber-200' },
            { id: 'used' as const, label: '✅ Đã cho thi', count: statusCounts.used, activeCls: 'bg-emerald-600 text-white shadow-xs', idleCls: 'bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 border border-emerald-200' },
            { id: 'archived' as const, label: '📦 Lưu trữ', count: statusCounts.archived, activeCls: 'bg-slate-700 text-white shadow-xs', idleCls: 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200' },
            { id: 'all' as const, label: 'Tất cả', count: statusCounts.all, activeCls: 'bg-indigo-600 text-white shadow-xs', idleCls: 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200' },
          ].map((tab) => {
            const active = statusFilter === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${active ? tab.activeCls : tab.idleCls}`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-white/80 text-slate-700'}`}>
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (selectedIds.length === visibleExamIds.length && visibleExamIds.length > 0) {
                setSelectedIds([])
              } else {
                setSelectedIds(visibleExamIds)
              }
            }}
            className="text-xs font-bold text-slate-600 hover:text-teal-700 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-teal-50/60 transition-colors flex items-center gap-1.5"
            title="Chọn nhanh các đề đang hiển thị để chuyển thư mục hoặc lưu trữ hàng loạt"
          >
            <CheckSquare className="w-3.5 h-3.5 text-teal-600" />
            {selectedIds.length > 0 && selectedIds.length === visibleExamIds.length ? 'Bỏ chọn hết' : 'Chọn nhiều đề'}
          </button>
        </div>
      </div>

      {/* Thanh Thao tác Hàng loạt khi đang chọn >= 1 đề */}
      {selectedIds.length > 0 && (
        <div className="bg-teal-900 text-white px-4 py-3 rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-150">
          <div className="flex items-center gap-2.5 text-xs font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-teal-700 text-teal-100">
              Đã chọn {selectedIds.length} đề
            </span>
            <button
              onClick={() => setSelectedIds([])}
              className="text-teal-200 hover:text-white underline text-[11px]"
            >
              Bỏ chọn
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-teal-800/80 px-2 py-1 rounded-xl border border-teal-700">
              <select
                value={batchFolder}
                onChange={(e) => setBatchFolder(e.target.value)}
                disabled={batchBusy}
                className="bg-transparent text-white text-xs font-bold outline-none cursor-pointer"
              >
                {FOLDER_DEFS.map((f) => (
                  <option key={f.id} value={f.id} className="text-slate-800">
                    📁 {f.label}
                  </option>
                ))}
              </select>
              <button
                onClick={handleBatchMoveFolder}
                disabled={batchBusy}
                className="px-2.5 py-1 rounded-lg bg-teal-500 hover:bg-teal-400 text-white text-xs font-bold transition-colors disabled:opacity-60"
              >
                Chuyển thư mục
              </button>
            </div>

            <button
              onClick={() => handleBatchSetUsed(true)}
              disabled={batchBusy}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors disabled:opacity-60"
            >
              ✅ Đã cho thi
            </button>

            <button
              onClick={() => handleBatchSetUsed(false)}
              disabled={batchBusy}
              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors disabled:opacity-60"
            >
              🆕 Chưa đưa lên
            </button>

            {statusFilter === 'archived' ? (
              <button
                onClick={() => handleBatchSetArchive(false)}
                disabled={batchBusy}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition-colors disabled:opacity-60"
              >
                ♻️ Khôi phục
              </button>
            ) : (
              <button
                onClick={() => handleBatchSetArchive(true)}
                disabled={batchBusy}
                className="px-3 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold transition-colors disabled:opacity-60"
              >
                📦 Lưu trữ gọn
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3. Thanh Chọn Khối Lớp (Grade Selector Bar) */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2 overflow-x-auto custom-scrollbar">
        <button
          onClick={() => { setSelectedGrade('all'); setActiveFolderTab('all'); }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 flex-shrink-0 ${
            selectedGrade === 'all'
              ? 'bg-teal-700 text-white shadow-md shadow-teal-700/20'
              : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Tất cả các khối</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${selectedGrade === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
            {statusFilteredExams.length}
          </span>
        </button>

        <div className="h-6 w-px bg-slate-200 mx-1 flex-shrink-0" />

        {grades.map(grade => {
          const list = examsByGrade[grade] || []
          const isSelected = selectedGrade === grade
          return (
            <button
              key={grade}
              onClick={() => { setSelectedGrade(grade); setActiveFolderTab('all'); }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 flex-shrink-0 ${
                isSelected
                  ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <span>Khối {grade}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                {list.length}
              </span>
            </button>
          )
        })}

        {examsByGrade.others.length > 0 && (
          <button
            onClick={() => { setSelectedGrade('others'); setActiveFolderTab('all'); }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 flex-shrink-0 ${
              selectedGrade === 'others'
                ? 'bg-slate-700 text-white shadow-md shadow-slate-700/20'
                : 'bg-slate-50 text-slate-500 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <span>Chưa phân loại</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${selectedGrade === 'others' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'}`}>
              {examsByGrade.others.length}
            </span>
          </button>
        )}
      </div>

      {/* 4. HIỂN THỊ NỘI DUNG THEO 2 CHẾ ĐỘ */}

      {/* CHẾ ĐỘ A: CHỌN MỘT KHỐI CỤ THỂ -> HIỂN THỊ CÁC THƯ MỤC LỚN (MẶC ĐỊNH + TÙY CHỈNH) */}
      {selectedGrade !== 'all' ? (
        (() => {
          const currentList = selectedGrade === 'others' ? examsByGrade.others : (examsByGrade[selectedGrade] || [])
          const gradeTitle = selectedGrade === 'others' ? 'Đề thi chưa phân loại khối' : `Khối ${selectedGrade}`
          
          // Phân nhóm đề trong khối theo toàn bộ thư mục hiện có
          const folderGroups: Record<string, any[]> = {}
          FOLDER_DEFS.forEach((f) => {
            folderGroups[f.id] = currentList.filter((e) => getExamFolder(e) === f.id)
          })

          // Lọc theo folder tab đang chọn
          const displayedList = activeFolderTab === 'all' ? currentList : (folderGroups[activeFolderTab] || [])
          const filteredExams = filterBySearch(displayedList)
          const activeFolderMeta = activeFolderTab === 'all' ? null : getFolderMeta(activeFolderTab)

          return (
            <div className="space-y-6">
              {/* Các Thẻ Thư Mục Lớn Trực Quan */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                {/* Thẻ Tất cả */}
                <div 
                  onClick={() => setActiveFolderTab('all')}
                  className={`cursor-pointer p-4 rounded-2xl border-2 transition-all flex flex-col justify-between ${
                    activeFolderTab === 'all'
                      ? 'border-teal-500 bg-teal-50/70 shadow-md ring-2 ring-teal-500/20'
                      : 'border-slate-200 bg-white hover:border-teal-300 hover:shadow-xs'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="p-2 rounded-xl bg-teal-100 text-teal-700">
                      <FolderOpen className="w-5 h-5" />
                    </span>
                    <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                      {currentList.length} đề
                    </span>
                  </div>
                  <div className="mt-3">
                    <h4 className="font-bold text-slate-800 text-sm">Tất cả đề thi</h4>
                    <p className="text-[11px] text-gray-400 mt-0.5">Toàn bộ {gradeTitle}</p>
                  </div>
                </div>

                {/* Các thư mục kỳ thi + tùy chỉnh + Khác */}
                {FOLDER_DEFS.map(folder => {
                  const count = (folderGroups[folder.id] || []).length
                  const isActive = activeFolderTab === folder.id

                  return (
                    <div 
                      key={folder.id}
                      onClick={() => setActiveFolderTab(folder.id)}
                      className={`cursor-pointer p-4 rounded-2xl border-2 transition-all flex flex-col justify-between ${
                        isActive
                          ? `${folder.border} ${folder.bg} shadow-md ring-2 ring-teal-500/20`
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`p-2 rounded-xl ${folder.badge}`}>
                          <Folder className="w-5 h-5" />
                        </span>
                        <span className={`text-xs font-extrabold px-2 py-0.5 rounded-full ${folder.badge}`}>
                          {count} đề
                        </span>
                      </div>
                      <div className="mt-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className={`font-bold text-sm ${folder.text}`}>{folder.label}</h4>
                          <span className="text-[10px] text-gray-400 font-medium truncate">({folder.fullLabel})</span>
                        </div>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {folder.isDefault ? `Thư mục đề thi ${folder.label}` : 'Thư mục tự tạo'}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Danh sách đề thi trong khối & thư mục đang chọn */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-800 text-base flex items-center gap-2">
                      <FolderOpen className="w-5 h-5 text-teal-600" />
                      {gradeTitle} / {activeFolderMeta ? `Thư mục ${activeFolderMeta.label}` : 'Tất cả thư mục'}
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {filteredExams.length} đề thi
                    </span>
                  </div>

                  <button
                    onClick={() => setSelectedGrade('all')}
                    className="text-xs font-bold text-teal-600 hover:text-teal-700 hover:underline flex items-center gap-1"
                  >
                    Xem tất cả khối →
                  </button>
                </div>

                {filteredExams.length === 0 ? (
                  <div className="text-center py-12 text-gray-400 text-xs italic bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                    Chưa có đề thi nào phù hợp trong thư mục & bộ lọc trạng thái này.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {filteredExams.map(exam => renderExamCard(exam))}
                  </div>
                )}
              </div>
            </div>
          )
        })()
      ) : (
        /* CHẾ ĐỘ B: TẤT CẢ CÁC KHỐI (LƯỚI 7 CỘT KHỐI VỚI BỘ LỌC THƯ MỤC TRÊN TỪNG CỘT) */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {grades.map(grade => {
            const rawList = examsByGrade[grade] || []
            const activeColFolder = columnFolders[grade] || 'all'

            // Lọc theo folder của từng cột
            const listByFolder = activeColFolder === 'all' 
              ? rawList 
              : rawList.filter(e => getExamFolder(e) === activeColFolder)
            const list = filterBySearch(listByFolder)

            // Đếm số lượng từng folder trong khối này
            const counts: Record<string, number> = { all: rawList.length }
            FOLDER_DEFS.forEach((f) => {
              counts[f.id] = rawList.filter((e) => getExamFolder(e) === f.id).length
            })

            const themeMap: Record<number, { border: string; text: string; badge: string; tabActive: string }> = {
              6: { border: 'border-blue-500', text: 'text-blue-700', badge: 'bg-blue-100 text-blue-800', tabActive: 'bg-blue-600 text-white' },
              7: { border: 'border-emerald-500', text: 'text-emerald-700', badge: 'bg-emerald-100 text-emerald-800', tabActive: 'bg-emerald-600 text-white' },
              8: { border: 'border-orange-500', text: 'text-orange-700', badge: 'bg-orange-100 text-orange-800', tabActive: 'bg-orange-600 text-white' },
              9: { border: 'border-purple-500', text: 'text-purple-700', badge: 'bg-purple-100 text-purple-800', tabActive: 'bg-purple-600 text-white' },
              10: { border: 'border-pink-500', text: 'text-pink-700', badge: 'bg-pink-100 text-pink-800', tabActive: 'bg-pink-600 text-white' },
              11: { border: 'border-indigo-500', text: 'text-indigo-700', badge: 'bg-indigo-100 text-indigo-800', tabActive: 'bg-indigo-600 text-white' },
              12: { border: 'border-rose-500', text: 'text-rose-700', badge: 'bg-rose-100 text-rose-800', tabActive: 'bg-rose-600 text-white' },
            }
            const theme = themeMap[grade]

            return (
              <div key={grade} className={`flex flex-col rounded-2xl border-t-4 ${theme.border} bg-white shadow-sm overflow-hidden min-h-[460px]`}>
                {/* Header của cột */}
                <div className="px-4 py-3 bg-gray-50/90 border-b border-gray-100 flex justify-between items-center">
                  <div className="flex items-center gap-1.5">
                    <button 
                      onClick={() => setSelectedGrade(grade)} 
                      className={`font-bold text-base hover:underline ${theme.text}`}
                      title="Bấm để phóng to xem riêng khối này"
                    >
                      Khối {grade}
                    </button>
                    <ChevronRight className="w-3.5 h-3.5 text-gray-400 cursor-pointer" onClick={() => setSelectedGrade(grade)} />
                  </div>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${theme.badge}`}>
                    {rawList.length} đề
                  </span>
                </div>

                {/* Thư Mục Tabs (GK1, CK1, GK2, CK2 + Tùy chỉnh + Khác) Dưới Header */}
                <div className="p-2 bg-slate-50/70 border-b border-slate-100 flex items-center gap-1 overflow-x-auto scrollbar-none text-[10.5px]">
                  <button
                    onClick={() => setColumnFolders(prev => ({ ...prev, [grade]: 'all' }))}
                    className={`px-2 py-1 rounded-md font-bold transition-all flex-shrink-0 ${
                      activeColFolder === 'all'
                        ? 'bg-slate-700 text-white shadow-xs'
                        : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    Tất cả ({counts.all})
                  </button>

                  {FOLDER_DEFS.map((f) => {
                    const fCount = counts[f.id] || 0
                    if (f.id === 'KHAC' && fCount === 0) return null
                    const isColActive = activeColFolder === f.id
                    return (
                      <button
                        key={f.id}
                        onClick={() => setColumnFolders(prev => ({ ...prev, [grade]: f.id }))}
                        className={`px-2 py-1 rounded-md font-bold transition-all flex-shrink-0 ${
                          isColActive ? f.tabActive : f.tabInactive
                        }`}
                      >
                        {f.label} ({fCount})
                      </button>
                    )
                  })}
                </div>

                {/* Danh sách đề thi */}
                <div className="p-3 flex-1 space-y-3 overflow-y-auto max-h-[600px] custom-scrollbar bg-slate-50/30">
                  {loading && list.length === 0 && exams.length === 0 ? (
                    <div className="flex justify-center items-center h-32">
                      <RefreshCw className="w-5 h-5 animate-spin text-gray-400" />
                    </div>
                  ) : list.length === 0 ? (
                    <div className="text-center py-8 text-gray-400 text-xs italic">
                      {activeColFolder === 'all'
                        ? 'Không có đề phù hợp bộ lọc'
                        : `Chưa có đề trong thư mục ${getFolderMeta(activeColFolder).label}`}
                    </div>
                  ) : (
                    list.map(exam => renderExamCard(exam))
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Đề thi khác (nếu có và ở chế độ xem tất cả) */}
      {selectedGrade === 'all' && examsByGrade.others.length > 0 && (
        <div className="mt-8 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <h3 className="font-extrabold text-sm text-slate-700 uppercase tracking-wider">Đề thi chưa phân loại khối</h3>
              <span className="bg-slate-100 text-slate-700 text-xs font-bold px-2 py-0.5 rounded-full">
                {examsByGrade.others.length} đề
              </span>
            </div>
            <button 
              onClick={() => setSelectedGrade('others')}
              className="text-xs text-teal-600 font-bold hover:underline"
            >
              Xem chi tiết →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {filterBySearch(examsByGrade.others).map(exam => renderExamCard(exam))}
          </div>
        </div>
      )}

{/* ✅ MODAL CẤU HÌNH ĐIỂM (Đã sửa size thành 3xl) */}
      <Modal open={!!configExam} onClose={() => setConfigExam(null)} title="" size="3xl" >
        {configExam && (
          <div className="-m-6">
            <PointsConfigEditor
              config={configExam.config}
              onChange={async (newConfig) => {
                const newData = { ...configExam.data, pointsConfig: newConfig };
                await supabase.from('exams').update({ data: newData }).eq('id', configExam.id);
                toast.success('Lưu cấu hình điểm thành công!');
                setConfigExam(null);
              }}
              onClose={() => setConfigExam(null)}
            />
          </div>
        )}
      </Modal>

      {/* ✅ MODAL XEM TRƯỚC VÀ CHỈNH SỬA ĐỀ THI */}
      <Modal open={!!previewData} onClose={() => { if(!savingEdit) setPreviewData(null); setEditingQuestionId(null); }} title={`Xem trước & Biên tập: ${previewData?.title}`} size="3xl">
        <div className="space-y-8 max-h-[75vh] overflow-y-auto pr-2 bg-gray-50 p-4 rounded-xl">
          
          {[1, 2, 3, 4].map(part => {
            const questionsInPart = previewData?.questions?.filter((q: any) => {
              const qPart = typeof q.part === 'string' ? parseInt(q.part.replace(/\D/g, '')) : q.part;
              return qPart === part;
            }) || [];

            if (questionsInPart.length === 0) return null;

            const partTitles: Record<number, { title: string, desc: string, color: string }> = {
              1: { title: 'PHẦN 1. TRẮC NGHIỆM NHIỀU LỰA CHỌN', desc: 'Mỗi câu chọn 1 đáp án đúng (A, B, C, D)', color: 'bg-blue-600' },
              2: { title: 'PHẦN 2. TRẮC NGHIỆM ĐÚNG/SAI', desc: 'Chọn Đúng hoặc Sai cho mỗi ý a, b, c, d', color: 'bg-emerald-600' },
              3: { title: 'PHẦN 3. TRẢ LỜI NGẮN', desc: 'Điền đáp án số vào ô trống', color: 'bg-orange-600' },
              4: { title: 'PHẦN 4. TỰ LUẬN', desc: 'Trình bày lời giải chi tiết', color: 'bg-violet-600' }
            };

            const info = partTitles[part];

            return (
              <div key={part} className="space-y-4">
                <div className={`p-4 rounded-xl shadow-md text-white ${info.color} bg-gradient-to-r from-black/10 to-transparent`}>
                  <h3 className="font-bold text-lg">{info.title}</h3>
                  <p className="text-sm opacity-90">{info.desc}</p>
                </div>

                {questionsInPart.map((q: any) => {
                  const displayQNum = globalQuestionNumber++;
                  const isEditingThis = editingQuestionId === q.number;

                  return (
                    <div key={q.number} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
                      
                      {/* Tiêu đề & Nút thao tác câu hỏi */}
                      <div className="flex justify-between items-start mb-4 border-b border-gray-50 pb-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 bg-teal-100 text-teal-700 font-bold rounded-full flex items-center justify-center flex-shrink-0">
                            {displayQNum}
                          </div>
                          <span className="text-xs text-gray-400 font-mono">ID: {q.number}</span>
                        </div>
                        
                        {/* Nút sửa / lưu */}
                        {!isEditingThis ? (
                          <button 
                            onClick={() => startEditing(q)}
                            className="btn-outline py-1.5 px-3 rounded-lg text-xs font-bold flex items-center gap-1 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-300 transition-all"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Sửa câu này
                          </button>
                        ) : (
                          <div className="flex gap-2">
                            <button 
                              onClick={saveQuestionEdit}
                              disabled={savingEdit}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white py-1.5 px-3.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all shadow-sm"
                            >
                              <Save className="w-3.5 h-3.5" /> {savingEdit ? 'Đang lưu...' : 'Lưu'}
                            </button>
                            <button 
                              onClick={() => { setEditingQuestionId(null); setEditForm(null); }}
                              disabled={savingEdit}
                              className="bg-gray-200 hover:bg-gray-300 text-gray-700 py-1.5 px-3 rounded-lg text-xs font-bold flex items-center gap-1 transition-all"
                            >
                              <X className="w-3.5 h-3.5" /> Hủy
                            </button>
                          </div>
                        )}
                      </div>

                      {/* CHẾ ĐỘ XEM THƯỜNG */}
                      {!isEditingThis ? (
                        <div className="space-y-4">
                          <div className="pl-12">
                            <MathText html={q.text} block className="text-gray-800 font-medium text-base leading-relaxed" />
                            {q.images?.map((img: any, idx: number) => (
                              <img 
                                key={idx} 
                                src={img.base64 ? `data:${img.contentType || 'image/png'};base64,${img.base64}` : `data:image/png;base64,${img.data}`} 
                                className="max-h-64 mt-3 rounded-lg border border-gray-200 shadow-sm" 
                                alt={`Ảnh câu ${displayQNum}`} 
                              />
                            ))}
                          </div>

                          {/* Phương án Phần 1 (Trắc nghiệm thường) */}
                          {part === 1 && q.options && q.options.length > 0 && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pl-12">
                              {q.options.map((opt: any, idx: number) => {
                                const isCorrect = q.correctAnswer?.toUpperCase() === opt.letter.toUpperCase();
                                const displayLetter = String.fromCharCode(65 + idx);

                                return (
                                  <div key={opt.letter} className={`flex items-start gap-3 p-3 rounded-xl border-2 ${isCorrect ? 'bg-blue-50 border-blue-300 shadow-sm' : 'bg-gray-50 border-gray-100'}`}>
                                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${isCorrect ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-600'}`}>
                                      {displayLetter}
                                    </span>
                                    <MathText html={opt.text} className={`text-sm pt-0.5 ${isCorrect ? 'text-blue-800 font-medium' : 'text-gray-700'}`} />
                                  </div>
                                )
                              })}
                            </div>
                          )}

                          {/* Phương án Phần 2 (Đúng / Sai) */}
                          {part === 2 && q.options && q.options.length > 0 && (
                            <div className="pl-12">
                              <div className="rounded-xl border border-gray-200 overflow-hidden shadow-sm">
                                <div className="grid grid-cols-[1fr_80px_80px] bg-slate-100 border-b border-gray-200 text-xs font-bold text-gray-500 text-center uppercase tracking-wider">
                                  <div className="py-2.5 px-4 text-left">Mệnh đề</div>
                                  <div className="py-2.5 border-l border-gray-200 text-emerald-700 bg-emerald-50/50">Đúng</div>
                                  <div className="py-2.5 border-l border-gray-200 text-red-700 bg-red-50/50">Sai</div>
                                </div>
                                <div className="divide-y divide-gray-100">
                                  {q.options.map((opt: any, idx: number) => {
                                    const isTrue = q.correctAnswer?.toLowerCase().includes(opt.letter.toLowerCase());
                                    const displayLetter = String.fromCharCode(97 + idx); // a, b, c, d
                                    
                                    return (
                                      <div key={opt.letter} className={`grid grid-cols-[1fr_80px_80px] text-sm items-stretch ${isTrue ? 'bg-emerald-50/30' : 'bg-red-50/30'}`}>
                                        <div className="p-3 flex gap-2.5 items-start">
                                          <span className={`font-bold mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] text-white shadow-sm flex-shrink-0 ${isTrue ? 'bg-emerald-500' : 'bg-red-400'}`}>
                                            {displayLetter}
                                          </span>
                                          <MathText html={opt.text} className="text-gray-700 leading-relaxed pt-px" />
                                        </div>
                                        <div className={`border-l border-gray-200 flex items-center justify-center ${isTrue ? 'bg-emerald-500 text-white' : ''}`}>
                                          {isTrue ? <span className="font-bold text-sm">✓</span> : <span className="w-3 h-3 border border-gray-300 rounded-full bg-white"></span>}
                                        </div>
                                        <div className={`border-l border-gray-200 flex items-center justify-center ${!isTrue ? 'bg-red-500 text-white' : ''}`}>
                                          {!isTrue ? <span className="font-bold text-sm">✕</span> : <span className="w-3 h-3 border border-gray-300 rounded-full bg-white"></span>}
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Phương án Phần 3 (Trả lời ngắn) */}
                          {part === 3 && q.correctAnswer && (
                            <div className="pl-12">
                              <div className="inline-block bg-orange-50 border border-orange-200 rounded-lg px-4 py-2">
                                <span className="text-orange-800 font-bold text-sm">Đáp án: </span>
                                <span className="text-orange-900 font-bold text-lg ml-1">{q.correctAnswer}</span>
                              </div>
                            </div>
                          )}

                          {/* Lời giải chi tiết */}
                          {q.solution && (
                            <div className="pl-12">
                              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                                <span className="font-bold text-slate-700 text-sm block mb-2">💡 Lời giải chi tiết:</span>
                                <MathText html={q.solution} className="text-sm text-slate-700 leading-relaxed" block />
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        // CHẾ ĐỘ CHỈNH SỬA TRỰC TIẾP
                        <div className="space-y-4 pl-4 border-l-4 border-amber-400 bg-amber-50/30 p-4 rounded-r-xl">
                          <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1">Nội dung câu hỏi *</label>
                            <textarea 
                              value={editForm.text}
                              onChange={e => setEditForm({ ...editForm, text: e.target.value })}
                              className="input font-mono text-sm"
                              rows={3}
                            />
                          </div>

                          {/* Chỉnh sửa Phần 1 - Trắc nghiệm */}
                          {part === 1 && editForm.options && (
                            <div className="space-y-3">
                              <label className="block text-xs font-bold text-gray-500">Các phương án và đáp án đúng</label>
                              <div className="grid grid-cols-1 gap-2">
                                {editForm.options.map((opt: any, idx: number) => {
                                  const letter = opt.letter.toUpperCase();
                                  const isCorrect = editForm.correctAnswer?.toUpperCase() === letter;

                                  return (
                                    <div key={opt.letter} className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setEditForm({ ...editForm, correctAnswer: letter })}
                                        className={`w-8 h-8 rounded-full font-bold text-xs flex-shrink-0 transition-all ${isCorrect ? 'bg-blue-600 text-white border-2 border-blue-700' : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200'}`}
                                      >
                                        {letter}
                                      </button>
                                      <input 
                                        type="text" 
                                        value={opt.text}
                                        onChange={e => {
                                          const newOpts = [...editForm.options];
                                          newOpts[idx].text = e.target.value;
                                          setEditForm({ ...editForm, options: newOpts });
                                        }}
                                        className="input py-1 text-sm flex-1"
                                      />
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )}

                          {/* Chỉnh sửa Phần 2 - Đúng / Sai */}
                          {part === 2 && editForm.options && (
                            <div className="space-y-3">
                              <label className="block text-xs font-bold text-gray-500">Các mệnh đề và trạng thái Đúng (T) / Sai (F)</label>
                              <div className="space-y-2">
                                {editForm.options.map((opt: any, idx: number) => {
                                  const letter = opt.letter.toLowerCase();
                                  const isTrue = editForm.correctAnswer?.toLowerCase().includes(letter);

                                  const handleToggleTF = () => {
                                    let currentAnsArr = editForm.correctAnswer ? editForm.correctAnswer.toLowerCase().split(',').filter(Boolean) : [];
                                    if (isTrue) {
                                      currentAnsArr = currentAnsArr.filter((item: string) => item !== letter);
                                    } else {
                                      currentAnsArr.push(letter);
                                    }
                                    setEditForm({ ...editForm, correctAnswer: currentAnsArr.sort().join(',') });
                                  };

                                  return (
                                    <div key={opt.letter} className="flex items-start gap-2">
                                      <button
                                        type="button"
                                        onClick={handleToggleTF}
                                        className={`py-1.5 px-3 rounded-lg text-xs font-bold flex-shrink-0 transition-all ${isTrue ? 'bg-emerald-600 text-white' : 'bg-red-500 text-white'}`}
                                      >
                                        Mệnh đề {letter.toUpperCase()}: {isTrue ? 'ĐÚNG' : 'SAI'}
                                      </button>
                                      <input 
                                        type="text" 
                                        value={opt.text}
                                        onChange={e => {
                                          const newOpts = [...editForm.options];
                                          newOpts[idx].text = e.target.value;
                                          setEditForm({ ...editForm, options: newOpts });
                                        }}
                                        className="input py-1 text-sm flex-1"
                                      />
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )}

                          {/* Chỉnh sửa Phần 3 */}
                          {part === 3 && (
                            <div>
                              <label className="block text-xs font-bold text-gray-500 mb-1">Đáp án đúng (Kết quả ngắn) *</label>
                              <input 
                                type="text" 
                                value={editForm.correctAnswer || ''}
                                onChange={e => setEditForm({ ...editForm, correctAnswer: e.target.value })}
                                className="input py-1.5 font-bold text-orange-700"
                              />
                            </div>
                          )}

                          {/* Chỉnh sửa Lời giải */}
                          <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1">Lời giải chi tiết</label>
                            <textarea 
                              value={editForm.solution || ''}
                              onChange={e => setEditForm({ ...editForm, solution: e.target.value })}
                              className="input font-mono text-xs"
                              rows={2}
                              placeholder="Nhập lời giải..."
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </Modal>

      {/* ✅ MODAL XEM TRƯỚC PDF */}
      {pdfUrlToView && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-5xl bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/50">
              <span className="font-extrabold text-slate-800 flex items-center gap-2">
                <BookOpen size={18} className="text-teal-600 animate-pulse" />
                Xem trước tài liệu PDF
              </span>
              <div className="flex gap-2">
                <button 
                  onClick={() => window.open(pdfUrlToView, '_blank')} 
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 text-xs flex items-center gap-1.5 transition-all"
                >
                  Mở tab mới
                </button>
                <button 
                  onClick={() => setPdfUrlToView(null)} 
                  className="p-2 rounded-xl hover:bg-slate-100 transition-all"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="h-[75vh]">
              <iframe src={pdfUrlToView} className="w-full h-full border-none" title="pdf-viewer" />
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-gray-400">
              Mẹo: Nếu trình duyệt không tự động tải PDF, bạn hãy bấm vào nút "Mở tab mới" để xem chi tiết.
            </div>
          </div>
        </div>
      )}

      {/* ✅ MODAL QUẢN LÝ THƯ MỤC TÙY CHỈNH */}
      <Modal
        open={folderModalOpen}
        onClose={() => { setFolderModalOpen(false); setEditingFolderId(null); }}
        title="Quản lý thư mục Ngân hàng đề"
        size="lg"
      >
        <div className="space-y-5">
          {/* Form tạo thư mục mới */}
          <div className="bg-teal-50/60 border border-teal-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-teal-900 flex items-center gap-1.5">
                <FolderPlus className="w-4 h-4 text-teal-600" /> Tạo thư mục mới
              </h4>
              <span className="text-[11px] text-teal-700">Dữ liệu đề thi cũ luôn được giữ nguyên</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Tên thư mục (VD: Đề luyện tuần, Thi thử...)"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void handleAddCustomFolder() }}
                className="input text-xs py-2 bg-white"
              />
              <input
                type="text"
                placeholder="Mô tả ngắn (không bắt buộc)"
                value={newFolderDesc}
                onChange={(e) => setNewFolderDesc(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void handleAddCustomFolder() }}
                className="input text-xs py-2 bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">Màu nhãn:</span>
                {Object.values(FOLDER_COLOR_THEMES).map((theme) => (
                  <button
                    key={theme.key}
                    type="button"
                    onClick={() => setNewFolderColor(theme.key)}
                    className={`w-5 h-5 rounded-full ${theme.swatch} transition-transform ${
                      newFolderColor === theme.key ? 'ring-2 ring-offset-2 ring-teal-600 scale-110' : 'opacity-70 hover:opacity-100'
                    }`}
                    title={theme.label}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={handleAddCustomFolder}
                className="btn-teal px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <FolderPlus className="w-3.5 h-3.5" /> Thêm thư mục
              </button>
            </div>

            {/* Gợi ý tạo nhanh */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-teal-200/60">
              <span className="text-[11px] text-teal-800 font-semibold">Gợi ý nhanh:</span>
              {[
                { label: 'Đề tuần', desc: 'Luyện tập hàng tuần', color: 'cyan' },
                { label: '15 phút', desc: 'Kiểm tra thường xuyên', color: 'amber' },
                { label: 'Thi thử', desc: 'Đề thi thử / tổng hợp', color: 'rose' },
                { label: 'Chuyên đề', desc: 'Ôn tập theo chuyên đề', color: 'indigo' },
                { label: 'HSG', desc: 'Bồi dưỡng học sinh giỏi', color: 'purple' },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setNewFolderName(preset.label)
                    setNewFolderDesc(preset.desc)
                    setNewFolderColor(preset.color)
                  }}
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-white border border-teal-200 text-teal-800 hover:bg-teal-100 transition-colors"
                >
                  + {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Danh sách thư mục tùy chỉnh */}
          <div className="space-y-2">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500">
              Thư mục tự tạo ({customFolders.length})
            </h4>
            {customFolders.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400 italic bg-slate-50 rounded-xl border border-dashed border-slate-200">
                Chưa có thư mục tự tạo nào. Hãy thêm ở khung phía trên.
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {customFolders.map((cf) => {
                  const theme = FOLDER_COLOR_THEMES[cf.colorKey] || FOLDER_COLOR_THEMES.teal
                  const countInFolder = exams.filter((e) => getExamFolder(e) === cf.id).length
                  const isEditing = editingFolderId === cf.id

                  return (
                    <div
                      key={cf.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-white"
                    >
                      {isEditing ? (
                        <div className="flex-1 flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={editingFolderName}
                            onChange={(e) => setEditingFolderName(e.target.value)}
                            className="input text-xs py-1.5 w-36"
                            autoFocus
                          />
                          <input
                            type="text"
                            value={editingFolderDesc}
                            onChange={(e) => setEditingFolderDesc(e.target.value)}
                            placeholder="Mô tả"
                            className="input text-xs py-1.5 flex-1 min-w-[120px]"
                          />
                          <div className="flex items-center gap-1">
                            {Object.values(FOLDER_COLOR_THEMES).map((t) => (
                              <button
                                key={t.key}
                                type="button"
                                onClick={() => setEditingFolderColor(t.key)}
                                className={`w-4 h-4 rounded-full ${t.swatch} ${
                                  editingFolderColor === t.key ? 'ring-2 ring-offset-1 ring-teal-600' : 'opacity-65'
                                }`}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={handleSaveEditFolder}
                            className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            title="Lưu"
                          >
                            <Save className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFolderId(null)}
                            className="p-1.5 rounded-lg bg-slate-200 text-slate-700 hover:bg-slate-300"
                            title="Hủy"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2.5">
                            <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${theme.badge}`}>
                              📁 {cf.label}
                            </span>
                            <div>
                              <p className="text-xs text-slate-600 font-medium">{cf.fullLabel || 'Thư mục tùy chỉnh'}</p>
                              <p className="text-[11px] text-slate-400">{countInFolder} đề thi đang nằm trong thư mục này</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFolderId(cf.id)
                                setEditingFolderName(cf.label)
                                setEditingFolderDesc(cf.fullLabel || '')
                                setEditingFolderColor(cf.colorKey || 'teal')
                              }}
                              className="p-1.5 text-slate-500 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors"
                              title="Đổi tên / màu thư mục"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomFolder(cf)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Xóa thư mục (không xóa đề thi)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Thư mục mặc định */}
          <div className="pt-3 border-t border-slate-100">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400 mb-2">
              Thư mục mặc định của hệ thống
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {FOLDER_DEFS.filter((f) => f.isDefault).map((f) => (
                <span key={f.id} className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${f.badge}`}>
                  📁 {f.label} ({f.fullLabel})
                </span>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}
