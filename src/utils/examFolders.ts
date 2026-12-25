import { supabase } from '@/lib/supabase'

export interface FolderColorTheme {
  key: string
  label: string
  swatch: string
  badge: string
  border: string
  bg: string
  text: string
  tabActive: string
  tabInactive: string
}

export const FOLDER_COLOR_THEMES: Record<string, FolderColorTheme> = {
  blue: {
    key: 'blue',
    label: 'Xanh dương',
    swatch: 'bg-blue-500',
    badge: 'bg-blue-100 text-blue-800 border-blue-200',
    border: 'border-blue-500',
    bg: 'bg-blue-50/60',
    text: 'text-blue-700',
    tabActive: 'bg-blue-600 text-white shadow-xs',
    tabInactive: 'bg-blue-50/80 text-blue-700 hover:bg-blue-100 border border-blue-200',
  },
  emerald: {
    key: 'emerald',
    label: 'Xanh ngọc',
    swatch: 'bg-emerald-500',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    border: 'border-emerald-500',
    bg: 'bg-emerald-50/60',
    text: 'text-emerald-700',
    tabActive: 'bg-emerald-600 text-white shadow-xs',
    tabInactive: 'bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100 border border-emerald-200',
  },
  amber: {
    key: 'amber',
    label: 'Vàng cam',
    swatch: 'bg-amber-500',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    border: 'border-amber-500',
    bg: 'bg-amber-50/60',
    text: 'text-amber-700',
    tabActive: 'bg-amber-600 text-white shadow-xs',
    tabInactive: 'bg-amber-50/80 text-amber-700 hover:bg-amber-100 border border-amber-200',
  },
  purple: {
    key: 'purple',
    label: 'Tím',
    swatch: 'bg-purple-500',
    badge: 'bg-purple-100 text-purple-800 border-purple-200',
    border: 'border-purple-500',
    bg: 'bg-purple-50/60',
    text: 'text-purple-700',
    tabActive: 'bg-purple-600 text-white shadow-xs',
    tabInactive: 'bg-purple-50/80 text-purple-700 hover:bg-purple-100 border border-purple-200',
  },
  teal: {
    key: 'teal',
    label: 'Xanh mòng két',
    swatch: 'bg-teal-500',
    badge: 'bg-teal-100 text-teal-800 border-teal-200',
    border: 'border-teal-500',
    bg: 'bg-teal-50/60',
    text: 'text-teal-700',
    tabActive: 'bg-teal-600 text-white shadow-xs',
    tabInactive: 'bg-teal-50/80 text-teal-700 hover:bg-teal-100 border border-teal-200',
  },
  rose: {
    key: 'rose',
    label: 'Hồng đỏ',
    swatch: 'bg-rose-500',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    border: 'border-rose-500',
    bg: 'bg-rose-50/60',
    text: 'text-rose-700',
    tabActive: 'bg-rose-600 text-white shadow-xs',
    tabInactive: 'bg-rose-50/80 text-rose-700 hover:bg-rose-100 border border-rose-200',
  },
  indigo: {
    key: 'indigo',
    label: 'Chàm',
    swatch: 'bg-indigo-500',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    border: 'border-indigo-500',
    bg: 'bg-indigo-50/60',
    text: 'text-indigo-700',
    tabActive: 'bg-indigo-600 text-white shadow-xs',
    tabInactive: 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100 border border-indigo-200',
  },
  cyan: {
    key: 'cyan',
    label: 'Xanh lơ',
    swatch: 'bg-cyan-500',
    badge: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    border: 'border-cyan-500',
    bg: 'bg-cyan-50/60',
    text: 'text-cyan-700',
    tabActive: 'bg-cyan-600 text-white shadow-xs',
    tabInactive: 'bg-cyan-50/80 text-cyan-700 hover:bg-cyan-100 border border-cyan-200',
  },
  slate: {
    key: 'slate',
    label: 'Xám trung tính',
    swatch: 'bg-slate-500',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    border: 'border-slate-400',
    bg: 'bg-slate-50/60',
    text: 'text-slate-600',
    tabActive: 'bg-slate-600 text-white shadow-xs',
    tabInactive: 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200',
  },
}

export interface CustomExamFolder {
  id: string
  label: string
  fullLabel?: string
  colorKey: string
  parentId?: string | null
}

export interface ResolvedExamFolder extends FolderColorTheme {
  id: string
  label: string
  fullLabel: string
  isDefault: boolean
  parentId: string | null
}

const makeResolved = (
  id: string,
  label: string,
  fullLabel: string,
  colorKey: string,
  isDefault: boolean,
  parentId: string | null = null
): ResolvedExamFolder => {
  const theme = FOLDER_COLOR_THEMES[colorKey] || FOLDER_COLOR_THEMES.teal
  return {
    ...theme,
    id,
    label,
    fullLabel,
    isDefault,
    parentId,
  }
}

export const CORE_EXAM_FOLDERS: ResolvedExamFolder[] = [
  makeResolved('GK1', 'GK1', 'Giữa Học Kì 1', 'blue', true),
  makeResolved('CK1', 'CK1', 'Cuối Học Kì 1', 'emerald', true),
  makeResolved('GK2', 'GK2', 'Giữa Học Kì 2', 'amber', true),
  makeResolved('CK2', 'CK2', 'Cuối Học Kì 2', 'purple', true),
]

export const OTHER_EXAM_FOLDER: ResolvedExamFolder = makeResolved(
  'KHAC',
  'Khác',
  'BTVN / Thường Xuyên',
  'slate',
  true
)

const LOCAL_STORAGE_KEY = 'lttt_custom_exam_folders_v1'

export const readLocalCustomFolders = (): CustomExamFolder[] => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export const loadCustomFoldersFromUser = (user: any): CustomExamFolder[] => {
  const fromMeta = user?.user_metadata?.custom_exam_folders
  const fromLocal = readLocalCustomFolders()
  if (Array.isArray(fromMeta) && fromMeta.length > 0) {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fromMeta))
    } catch {
      // ignore storage quota errors
    }
    return fromMeta
  }
  return fromLocal
}

export const persistCustomFolders = async (folders: CustomExamFolder[]): Promise<void> => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(folders))
  } catch {
    // ignore storage quota errors
  }
  const { error } = await supabase.auth.updateUser({
    data: { custom_exam_folders: folders },
  })
  if (error) {
    console.warn('Không thể đồng bộ thư mục lên tài khoản Supabase, đã lưu cục bộ:', error.message)
  }
}

export const buildFolderCatalog = (
  customFolders: CustomExamFolder[],
  exams: any[] = []
): ResolvedExamFolder[] => {
  const customResolved = customFolders
    .filter((f) => f && f.id && !['GK1', 'CK1', 'GK2', 'CK2', 'KHAC', 'all'].includes(f.id))
    .map((f) =>
      makeResolved(
        f.id,
        f.label,
        f.fullLabel || 'Thư mục tùy chỉnh',
        f.colorKey,
        false,
        f.parentId && f.parentId !== f.id ? f.parentId : null
      )
    )

  const knownIds = new Set<string>([
    ...CORE_EXAM_FOLDERS.map((f) => f.id),
    ...customResolved.map((f) => f.id),
    OTHER_EXAM_FOLDER.id,
  ])

  // Nếu có đề thi đang gắn một folder ID chưa có trong danh sách hiện tại, tự khôi phục để không mất hiển thị
  const discoveredExtras: ResolvedExamFolder[] = []
  exams.forEach((exam) => {
    const rawFolder = exam?.folder || exam?.data?.folder || exam?.data?.category
    if (rawFolder && typeof rawFolder === 'string' && !knownIds.has(rawFolder)) {
      knownIds.add(rawFolder)
      discoveredExtras.push(
        makeResolved(rawFolder, rawFolder, 'Thư mục đã gán', 'cyan', false, null)
      )
    }
  })

  const all = [...CORE_EXAM_FOLDERS, ...customResolved, ...discoveredExtras, OTHER_EXAM_FOLDER]
  const byId = new Map(all.map((f) => [f.id, f]))

  // Đảm bảo không có parentId trỏ vào thư mục không tồn tại hoặc tạo vòng lặp
  return all.map((f) => {
    if (!f.parentId || !byId.has(f.parentId)) {
      return f.parentId ? { ...f, parentId: null } : f
    }
    const visited = new Set<string>([f.id])
    let cur: ResolvedExamFolder | undefined = byId.get(f.parentId)
    while (cur) {
      if (visited.has(cur.id)) {
        return { ...f, parentId: null }
      }
      visited.add(cur.id)
      cur = cur.parentId ? byId.get(cur.parentId) : undefined
    }
    return f
  })
}

export const getDescendantFolderIds = (
  folderId: string,
  catalog: ResolvedExamFolder[]
): Set<string> => {
  const result = new Set<string>([folderId])
  let added = true
  while (added) {
    added = false
    for (const f of catalog) {
      if (f.parentId && result.has(f.parentId) && !result.has(f.id)) {
        result.add(f.id)
        added = true
      }
    }
  }
  return result
}

export const getFolderBreadcrumb = (
  folderId: string,
  catalog: ResolvedExamFolder[]
): ResolvedExamFolder[] => {
  const byId = new Map(catalog.map((f) => [f.id, f]))
  const path: ResolvedExamFolder[] = []
  const seen = new Set<string>()
  let cur = byId.get(folderId)
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    path.unshift(cur)
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  }
  return path
}

export const getFolderOptionLabel = (
  folderId: string,
  catalog: ResolvedExamFolder[]
): string => {
  const path = getFolderBreadcrumb(folderId, catalog)
  return path.map((p) => p.label).join(' / ')
}

export const slugifyFolderId = (label: string): string => {
  const normalized = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
  return normalized ? `CUSTOM_${normalized}` : `CUSTOM_${Date.now()}`
}

const CORE_AND_OTHER_IDS = new Set(['GK1', 'CK1', 'GK2', 'CK2', 'KHAC'])

export const detectCoreFolderFromTitle = (title: string): 'GK1' | 'CK1' | 'GK2' | 'CK2' | null => {
  const t = (title || '').toLowerCase().replace(/[_-]+/g, ' ')
  if (/(gk\s*1\b|giữa\s*(?:học\s*)?k[ìỳ]\s*(?:1|i|m[ộo]t)\b|giữa\s*hk\s*(?:1|i)\b|gk\s*i\b|on\s*gk\s*mot|ôn\s*gk\s*(?:1|m[ộo]t)?\b|gk1)/.test(t)) return 'GK1'
  if (/(gk\s*2\b|giữa\s*(?:học\s*)?k[ìỳ]\s*(?:2|ii|hai)\b|giữa\s*hk\s*(?:2|ii)\b|gk\s*ii\b|ôn\s*gk\s*(?:2|hai)\b|gk2)/.test(t)) return 'GK2'
  if (/(ck\s*1\b|cuối\s*(?:học\s*)?k[ìỳ]\s*(?:1|i|m[ộo]t)\b|cuối\s*hk\s*(?:1|i)\b|ck\s*i\b|học\s*k[ìỳ]\s*(?:1|i|m[ộo]t)\b|\bhk\s*(?:1|i)\b|ck1|hk1)/.test(t)) return 'CK1'
  if (/(ck\s*2\b|cuối\s*(?:học\s*)?k[ìỳ]\s*(?:2|ii|hai)\b|cuối\s*hk\s*(?:2|ii)\b|ck\s*ii\b|học\s*k[ìỳ]\s*(?:2|ii|hai)\b|\bhk\s*(?:2|ii)\b|ck2|hk2)/.test(t)) return 'CK2'
  return null
}

export const getExamFolderId = (exam: any, validFolderIds: Set<string>): string => {
  const detectedCore = detectCoreFolderFromTitle(exam?.title || '')
  const custom = exam?.folder || exam?.data?.folder || exam?.data?.category
  if (custom && validFolderIds.has(custom)) {
    // Nếu tên đề ghi rõ GK1/CK1/GK2/CK2 và đang gắn nhầm vào nhóm mặc định khác (ví dụ mặc định GK1 khi tải lên), ưu tiên đúng thư mục theo tên đề
    if (detectedCore && CORE_AND_OTHER_IDS.has(custom)) {
      return detectedCore
    }
    return custom
  }
  return detectedCore || 'KHAC'
}

export const isJsonTrue = (val: unknown): boolean => val === true || val === 'true'
