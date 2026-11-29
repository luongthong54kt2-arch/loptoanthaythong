// @ts-nocheck
import React, { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  Share2,
  Users,
  MessageSquare,
  Smile,
  Shield,
  MoreHorizontal,
  PhoneOff,
  LayoutGrid,
  Maximize2,
  Minimize2,
  PenTool,
  Eraser,
  RotateCcw,
  Download,
  Send,
  Sparkles,
  Hand,
  Volume2,
  VolumeX,
  Lock,
  Unlock,
  CheckCircle2,
  Copy,
  ChevronDown,
  MonitorUp,
  FileText,
  Upload,
  Camera,
  Settings,
  Info
} from 'lucide-react'
import toast from 'react-hot-toast'

interface Participant {
  id: string
  name: string
  grade: string
  avatar?: string
  isTeacher?: boolean
  isMuted: boolean
  isVideoOff: boolean
  isSpeaking: boolean
  hasRaisedHand: boolean
}

interface ChatMessage {
  id: string
  sender: string
  grade: string
  text: string
  time: string
  isTeacher?: boolean
}

export default function LiveClassroomPage() {
  const navigate = useNavigate()
  const { user, isAdmin } = useAuthStore()

  // Quyền giáo viên
  const [isTeacher, setIsTeacher] = useState<boolean>(() => {
    const saved = localStorage.getItem('loptoan_user_role')
    if (saved === 'teacher') return true
    if (saved === 'student') return false
    return true // Mặc định trên localhost là Thầy Thông
  })

  // Trạng thái tham gia
  const [hasJoined, setHasJoined] = useState<boolean>(true)
  const [myName, setMyName] = useState<string>(() => {
    return localStorage.getItem('loptoan_student_name') || 'Thầy Nguyễn Lương Thông'
  })
  const [myGrade, setMyGrade] = useState<string>('Tất cả các khối')

  // Trạng thái cuộc gọi Zoom
  const [isMuted, setIsMuted] = useState(false)
  const [isVideoOff, setIsVideoOff] = useState(false)
  const [isScreenSharing, setIsScreenSharing] = useState(false)
  const [viewMode, setViewMode] = useState<'speaker' | 'gallery'>('speaker')
  const [activeTab, setActiveTab] = useState<'video' | 'whiteboard' | 'document'>('video')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const screenVideoRef = useRef<HTMLVideoElement>(null)
  const screenStreamRef = useRef<MediaStream | null>(null)
  const jitsiContainerRef = useRef<HTMLDivElement>(null)
  const jitsiApiRef = useRef<any>(null)
  const [isShareModalOpen, setIsShareModalOpen] = useState(false)
  const [shareSourceType, setShareSourceType] = useState<'screen' | 'whiteboard' | 'exam_pdf'>('screen')
  const [isAnnotating, setIsAnnotating] = useState(false)
  const [annotationColor, setAnnotationColor] = useState('#EF4444') // Bút đỏ khoanh bài
  const annotCanvasRef = useRef<HTMLCanvasElement>(null)
  const isAnnotDrawingRef = useRef(false)
  const lastAnnotPosRef = useRef({ x: 0, y: 0 })
  const [callDuration, setCallDuration] = useState(0)

  // Side drawers
  const [isParticipantsOpen, setIsParticipantsOpen] = useState(false)
  const [isChatOpen, setIsChatOpen] = useState(false)
  const [isHostToolsOpen, setIsHostToolsOpen] = useState(false)
  const [isReactionsOpen, setIsReactionsOpen] = useState(false)
  const [isInfoOpen, setIsInfoOpen] = useState(false)
  const [floatingEmojis, setFloatingEmojis] = useState<Array<{ id: number; emoji: string; x: number }>>([])

  // Cài đặt phòng
  const [roomTopic, setRoomTopic] = useState('LỚP HỌC TRỰC TUYẾN - TOÁN THẦY THÔNG')
  const [roomId] = useState('889 2468 1357')
  const [roomPass] = useState('3456')
  const [isRoomLocked, setIsRoomLocked] = useState(false)
  const [allowStudentShare, setAllowStudentShare] = useState(false)
  const [allowStudentChat, setAllowStudentChat] = useState(true)
  const [allowStudentUnmute, setAllowStudentUnmute] = useState(true)

  // Danh sách người tham gia (mô phỏng danh sách từ ảnh của Thầy)
  const [participants, setParticipants] = useState<Participant[]>([
    {
      id: 'teacher',
      name: 'Thầy Nguyễn Lương Thông',
      grade: 'Chủ phòng / Giáo viên',
      isTeacher: true,
      isMuted: false,
      isVideoOff: false,
      isSpeaking: true,
      hasRaisedHand: false
    },
    {
      id: 'p1',
      name: 'Hoàng My',
      grade: 'Lớp 7',
      isMuted: true,
      isVideoOff: false,
      isSpeaking: false,
      hasRaisedHand: false
    },
    {
      id: 'p2',
      name: 'Gia Huy',
      grade: 'Lớp 9',
      isMuted: true,
      isVideoOff: false,
      isSpeaking: false,
      hasRaisedHand: false
    },
    {
      id: 'p3',
      name: 'Văn Giang',
      grade: 'Lớp 8',
      isMuted: true,
      isVideoOff: false,
      isSpeaking: false,
      hasRaisedHand: false
    },
    {
      id: 'p4',
      name: 'Đức Phát',
      grade: 'Lớp 9',
      isMuted: true,
      isVideoOff: true,
      isSpeaking: false,
      hasRaisedHand: false
    },
    {
      id: 'p5',
      name: 'Nguyễn Bảo Hân',
      grade: 'Lớp 7',
      isMuted: true,
      isVideoOff: false,
      isSpeaking: false,
      hasRaisedHand: false
    }
  ])

  // Người đang được ghim lên sân khấu chính
  const [spotlightId, setSpotlightId] = useState<string>('p1')

  // Chat
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      sender: 'Thầy Nguyễn Lương Thông',
      grade: 'Giáo viên',
      text: 'Chào các em! Thầy đã mở phòng học. Các em mở vở ghi bài và tải đề cương ôn tập nhé!',
      time: '20:30',
      isTeacher: true
    },
    {
      id: '2',
      sender: 'Hoàng My',
      grade: 'Lớp 7',
      text: 'Dạ em chào Thầy Thông ạ!',
      time: '20:31'
    },
    {
      id: '3',
      sender: 'Gia Huy',
      grade: 'Lớp 9',
      text: 'Thầy ơi tí nữa có chữa phần hình học không ạ?',
      time: '20:32'
    }
  ])
  const [inputMsg, setInputMsg] = useState('')
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Whiteboard Canvas Cải Tiến Siêu Mượt Cho Chuột & Bút Vẽ
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [drawColor, setDrawColor] = useState('#FFFFFF') // Mặc định phấn trắng
  const [drawSize, setDrawSize] = useState(3)
  const [isEraser, setIsEraser] = useState(false) // Mặc định là Bút vẽ, KHÔNG phải Tẩy
  const [hasGrid, setHasGrid] = useState(true)
  const isDrawingRef = useRef(false)
  const lastPosRef = useRef({ x: 0, y: 0 })

  // Đếm thời gian lớp học
  useEffect(() => {
    const timer = setInterval(() => {
      setCallDuration(prev => prev + 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  const formatDuration = (secs: number) => {
    const h = Math.floor(secs / 3600)
    const m = Math.floor((secs % 3600) / 60)
    const s = secs % 60
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
    }
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  // Tắt tiếng tất cả (Mute All) - Quyền của Thầy
  const handleMuteAll = () => {
    jitsiApiRef.current?.executeCommand('muteEveryone', 'audio')
    setParticipants(prev =>
      prev.map(p => (p.isTeacher ? p : { ...p, isMuted: true, isSpeaking: false }))
    )
    toast.success('Đã tắt tiếng tất cả học sinh trong phòng!', {
      icon: '🔇',
      style: { background: '#1e293b', color: '#fff' }
    })
  }

  // Bật/tắt mic của 1 người
  const handleToggleMute = (id: string) => {
    setParticipants(prev =>
      prev.map(p => {
        if (p.id === id) {
          const nextMuted = !p.isMuted
          if (p.isTeacher) setIsMuted(nextMuted)
          return { ...p, isMuted: nextMuted, isSpeaking: !nextMuted }
        }
        return p
      })
    )
  }

  // Giơ tay phát biểu (Raise Hand)
  const handleRaiseHand = () => {
    setParticipants(prev =>
      prev.map(p => {
        if (p.isTeacher) return p
        return { ...p, hasRaisedHand: !p.hasRaisedHand }
      })
    )
    sendReaction('✋')
    toast('Em đã giơ tay phát biểu!', { icon: '✋' })
  }

  // Thả cảm xúc nổi
  const sendReaction = (emoji: string) => {
    const id = Date.now() + Math.random()
    const x = 30 + Math.random() * 40 // Vị trí ngang
    setFloatingEmojis(prev => [...prev, { id, emoji, x }])
    setIsReactionsOpen(false)

    setTimeout(() => {
      setFloatingEmojis(prev => prev.filter(e => e.id !== id))
    }, 3000)
  }

  // Khởi tạo Jitsi Meet External API để điều khiển chia sẻ màn hình trực tiếp
  useEffect(() => {
    let apiInstance: any = null

    const loadJitsiScript = () => {
      if ((window as any).JitsiMeetExternalAPI) {
        initJitsi()
        return
      }

      const script = document.createElement('script')
      script.src = 'https://meet.jit.si/external_api.js'
      script.async = true
      script.onload = () => initJitsi()
      document.body.appendChild(script)
    }

    const initJitsi = () => {
      if (!jitsiContainerRef.current || apiInstance || !(window as any).JitsiMeetExternalAPI) return

      // Dọn dẹp nội dung cũ
      jitsiContainerRef.current.innerHTML = ''

      try {
        const domain = 'meet.jit.si'
        const options = {
          roomName: 'LopToanThayThong_PhongHocChung',
          width: '100%',
          height: '100%',
          parentNode: jitsiContainerRef.current,
          userInfo: {
            displayName: isTeacher ? 'Thầy Nguyễn Lương Thông (Giáo viên)' : myName
          },
          configOverwrite: {
            startWithAudioMuted: false,
            startWithVideoMuted: false,
            prejoinConfig: { enabled: false },
            prejoinPageEnabled: false,
            defaultLanguage: 'vi',
            toolbarButtons: [
              'microphone',
              'camera',
              'desktop',
              'chat',
              'raisehand',
              'tileview',
              'videoquality',
              'fullscreen',
              'hangup',
              'mute-everyone'
            ]
          },
          interfaceConfigOverwrite: {
            SHOW_JITSI_WATERMARK: false,
            SHOW_WATERMARK_FOR_GUESTS: false,
            DEFAULT_BACKGROUND: '#121212',
            TOOLBAR_ALWAYS_VISIBLE: true
          }
        }

        apiInstance = new (window as any).JitsiMeetExternalAPI(domain, options)
        jitsiApiRef.current = apiInstance

        apiInstance.addListener('screenSharingStatusChanged', (event: any) => {
          setIsScreenSharing(!!event.on)
          if (event.on) {
            toast.success('Đang phát trực tiếp màn hình cho học sinh!', { icon: '🖥️' })
          } else {
            toast('Đã dừng chia sẻ màn hình')
          }
        })

        apiInstance.addListener('audioMuteStatusChanged', (event: any) => {
          setIsMuted(!!event.muted)
        })

        apiInstance.addListener('videoMuteStatusChanged', (event: any) => {
          setIsVideoOff(!!event.muted)
        })
      } catch (err) {
        console.error('Lỗi khởi tạo Jitsi API:', err)
      }
    }

    loadJitsiScript()

    return () => {
      if (apiInstance) {
        try {
          apiInstance.dispose()
        } catch {}
        apiInstance = null
        jitsiApiRef.current = null
      }
    }
  }, [isTeacher])

  const handleStopShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop())
      screenStreamRef.current = null
    }
    setIsScreenSharing(false)
    setIsAnnotating(false)
    toast('Đã dừng chia sẻ màn hình')
  }

  const handleStartShareSelected = async () => {
    setIsShareModalOpen(false)

    if (shareSourceType === 'whiteboard') {
      setActiveTab('whiteboard')
      toast.success('Đã mở Bảng trắng Zoom để giảng bài!')
      return
    }

    if (shareSourceType === 'exam_pdf') {
      setIsScreenSharing(true)
      setActiveTab('video')
      toast.success('Đang chiếu Đề thi PDF kèm Bút khoanh đáp án!')
      return
    }

    // Chia sẻ màn hình máy tính để viết lên Scrible Ink / Word / PowerPoint
    if (jitsiApiRef.current) {
      toast('Thầy hãy chọn tab "Cửa sổ" (Window) ➔ Bấm vào "Scrible Ink" ➔ Bấm "Chia sẻ" nhé!', {
        icon: '✍️',
        duration: 6000
      })
      jitsiApiRef.current.executeCommand('toggleShareScreen')
    } else {
      // Fallback native
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
        screenStreamRef.current = stream
        setIsScreenSharing(true)
        if (screenVideoRef.current) {
          screenVideoRef.current.srcObject = stream
        }
      } catch (e) {}
    }
  }

  // Chia sẻ màn hình có hiển thị trực tiếp Video bài giảng
  const handleShareScreen = async () => {
    if (!isScreenSharing) {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
          toast.error('Trình duyệt không hỗ trợ chia sẻ màn hình trực tiếp. Vui lòng dùng Chrome hoặc Edge!')
          return
        }

        toast('Vui lòng bấm chọn hình màn hình thu nhỏ rồi bấm nút "Chia sẻ"!', { icon: 'ℹ️', duration: 4000 })
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            cursor: 'always'
          },
          audio: false
        })

        screenStreamRef.current = stream
        setIsScreenSharing(true)
        setActiveTab('video')

        // Gắn stream vào video element
        setTimeout(() => {
          if (screenVideoRef.current) {
            screenVideoRef.current.srcObject = stream
          }
        }, 100)

        toast.success('Đang phát trực tiếp màn hình bài giảng!', { icon: '🖥️' })

        // Khi Thầy bấm 'Stop sharing' trên thanh popup của Windows/trình duyệt
        const track = stream.getVideoTracks()[0]
        if (track) {
          track.onended = () => {
            setIsScreenSharing(false)
            if (screenStreamRef.current) {
              screenStreamRef.current.getTracks().forEach(t => t.stop())
            }
            toast('Đã dừng chia sẻ màn hình')
          }
        }
      } catch (err: any) {
        if (err.name !== 'NotAllowedError') {
          console.error(err)
        }
        toast('Đã hủy chọn màn hình chia sẻ')
      }
    } else {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(t => t.stop())
        screenStreamRef.current = null
      }
      setIsScreenSharing(false)
      toast('Đã dừng chia sẻ màn hình')
    }
  }

  // Gửi tin nhắn chat
  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputMsg.trim()) return

    const newMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: isTeacher ? 'Thầy Nguyễn Lương Thông' : myName,
      grade: isTeacher ? 'Giáo viên' : myGrade,
      text: inputMsg.trim(),
      time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      isTeacher: isTeacher
    }

    setChatMessages(prev => [...prev, newMsg])
    setInputMsg('')
    setTimeout(() => {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, 100)
  }

  // Xử lý vẽ đè / khoanh tròn trên màn hình chia sẻ (Zoom Annotation)
  const handleAnnotDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isAnnotating) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const canvas = annotCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY

    lastAnnotPosRef.current = { x, y }
    isAnnotDrawingRef.current = true

    ctx.beginPath()
    ctx.arc(x, y, 2.5, 0, Math.PI * 2)
    ctx.fillStyle = annotationColor
    ctx.fill()
  }

  const handleAnnotMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isAnnotDrawingRef.current || !isAnnotating) return
    e.preventDefault()
    const canvas = annotCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY

    ctx.beginPath()
    ctx.moveTo(lastAnnotPosRef.current.x, lastAnnotPosRef.current.y)
    ctx.lineTo(x, y)
    ctx.strokeStyle = annotationColor
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke()

    lastAnnotPosRef.current = { x, y }
  }

  const handleAnnotUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isAnnotDrawingRef.current = false
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {}
  }

  const clearAnnotation = () => {
    const canvas = annotCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    toast('Đã xóa nét vẽ ghi chú')
  }

  // Setup bảng vẽ và tự động canh kích thước chuẩn
  const initCanvas = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const container = canvas.parentElement
    if (!container) return

    const rect = container.getBoundingClientRect()
    const w = Math.floor(rect.width) || 900
    const h = Math.floor(rect.height) || 600

    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (ctx) {
        drawBackground(ctx, w, h)
      }
    }
  }

  useEffect(() => {
    if (activeTab === 'whiteboard') {
      setIsEraser(false) // Luôn mặc định mở Bút vẽ khi vào bảng
      const timer = setTimeout(initCanvas, 50)
      window.addEventListener('resize', initCanvas)
      return () => {
        clearTimeout(timer)
        window.removeEventListener('resize', initCanvas)
      }
    }
  }, [activeTab, hasGrid])

  const drawBackground = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    // Nền bảng xanh phấn truyền thống
    ctx.fillStyle = '#06281e'
    ctx.fillRect(0, 0, w, h)

    if (hasGrid) {
      // Kẻ ô ly toán học
      ctx.strokeStyle = '#0d4a38'
      ctx.lineWidth = 1
      const gridSize = 40

      for (let x = 0; x < w; x += gridSize) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, h)
        ctx.stroke()
      }
      for (let y = 0; y < h; y += gridSize) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
        ctx.stroke()
      }
    }
  }

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const { x, y } = getCanvasCoords(e)
    lastPosRef.current = { x, y }
    isDrawingRef.current = true

    // Vẽ ngay 1 chấm tròn đầu nét bút
    ctx.beginPath()
    ctx.arc(x, y, (isEraser ? drawSize * 5 : drawSize) / 2, 0, Math.PI * 2)
    ctx.fillStyle = isEraser ? '#06281e' : drawColor
    ctx.fill()
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return
    e.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const { x, y } = getCanvasCoords(e)

    ctx.beginPath()
    ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y)
    ctx.lineTo(x, y)
    ctx.strokeStyle = isEraser ? '#06281e' : drawColor
    ctx.lineWidth = isEraser ? drawSize * 5 : drawSize
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke()

    lastPosRef.current = { x, y }
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDrawingRef.current = false
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {}
  }

  const clearCanvas = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    drawBackground(ctx, canvas.width, canvas.height)
    toast.success('Đã lau sạch bảng phấn!')
  }

  const downloadCanvasImage = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const link = document.createElement('a')
    link.download = `Bang_Toan_Thay_Thong_${Date.now()}.png`
    link.href = canvas.toDataURL()
    link.click()
    toast.success('Đã tải hình ảnh bài giảng về máy!')
  }

  // Toàn màn hình
  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {})
      setIsFullscreen(true)
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen()
        setIsFullscreen(false)
      }
    }
  }

  const currentSpotlight = participants.find(p => p.id === spotlightId) || participants[1]

  return (
    <div className="w-screen h-screen bg-[#111111] text-white flex flex-col select-none overflow-hidden font-sans">
      
      {/* ================= 1. HEADER CHUẨN ZOOM WORKPLACE ================= */}
      <header className="h-10 bg-[#1a1a1a] border-b border-[#2a2a2a] px-3 flex items-center justify-between z-20 shrink-0 text-xs">
        
        {/* Trái: Logo Zoom + Tên phòng */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 font-bold tracking-tight text-white cursor-pointer">
            <span className="text-blue-500 font-black text-sm">zoom</span>
            <span className="text-slate-400 font-medium text-[11px] px-1 py-0.2 rounded bg-slate-800">
              Workplace
            </span>
          </div>

          <div className="h-4 w-[1px] bg-slate-700" />

          {/* Nút thông tin phòng */}
          <button
            onClick={() => setIsInfoOpen(!isInfoOpen)}
            className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-slate-800 text-slate-300 hover:text-white transition"
          >
            <Info className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-medium truncate max-w-[280px]">
              Lớp Toán Thầy Thông (MK: {roomPass})
            </span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {/* Badge trạng thái bảo mật */}
          <div className="hidden sm:flex items-center gap-1 text-[11px] text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2 py-0.5 rounded-full">
            <Shield className="w-3 h-3" />
            <span>Đã mã hóa bảo mật</span>
          </div>
        </div>

        {/* Giữa: Thời lượng buổi học */}
        <div className="hidden md:flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span className="text-xs font-mono font-semibold text-slate-300">
            {formatDuration(callDuration)}
          </span>
        </div>

        {/* Phải: Chuyển đổi chế độ xem (View) & Toàn màn hình */}
        <div className="flex items-center gap-2">
          {/* Chế độ Bảng trắng / Video / Tài liệu */}
          <div className="flex items-center bg-[#252525] rounded-lg p-0.5 border border-slate-700">
            <button
              onClick={() => setActiveTab('video')}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                activeTab === 'video' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Camera
            </button>
            <button
              onClick={() => setActiveTab('whiteboard')}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                activeTab === 'whiteboard' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Bảng viết
            </button>
            <button
              onClick={() => setActiveTab('document')}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                activeTab === 'document' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Tài liệu
            </button>
          </div>

          {/* Switch Speaker / Gallery */}
          <button
            onClick={() => setViewMode(viewMode === 'speaker' ? 'gallery' : 'speaker')}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#252525] hover:bg-[#333] border border-slate-700 text-slate-300 hover:text-white transition text-[11px]"
            title="Đổi chế độ xem học sinh"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{viewMode === 'speaker' ? 'Gallery View' : 'Speaker View'}</span>
          </button>

          <button
            onClick={toggleFullScreen}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 hover:text-white transition"
            title="Toàn màn hình"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* ================= MODAL CHỌN NỘI DUNG CHIA SẺ CHUẨN ZOOM ================= */}
      {isShareModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-[#1f1f1f] border border-slate-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl overflow-hidden flex flex-col">
            
            {/* Header Modal Zoom */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-700 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <MonitorUp className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Chọn cửa sổ hoặc ứng dụng mà Thầy muốn chia sẻ</h3>
                  <p className="text-[11px] text-slate-400">Học sinh sẽ nhìn thấy nội dung này trên màn hình chính</p>
                </div>
              </div>
              <button
                onClick={() => setIsShareModalOpen(false)}
                className="text-slate-400 hover:text-white text-xs px-2.5 py-1 rounded-lg hover:bg-slate-800 transition"
              >
                ✕ Đóng
              </button>
            </div>

            {/* Các tùy chọn dạng ô Card chuẩn Zoom */}
            <div className="grid grid-cols-3 gap-3.5 mb-5">
              
              {/* Card 1: Toàn màn hình máy tính */}
              <div
                onClick={() => setShareSourceType('screen')}
                className={`p-3.5 rounded-xl border-2 cursor-pointer transition flex flex-col items-center text-center relative ${
                  shareSourceType === 'screen'
                    ? 'border-emerald-500 bg-emerald-950/30 shadow-lg shadow-emerald-950'
                    : 'border-slate-700 bg-[#292929] hover:border-slate-500'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-emerald-400 mb-2.5 shadow">
                  <MonitorUp className="w-6 h-6" />
                </div>
                <h4 className="text-xs font-bold text-white">Màn hình máy tính</h4>
                <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                  Chiếu file Word, PowerPoint, GeoGebra từ máy Thầy
                </p>
                {shareSourceType === 'screen' && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-emerald-500" />
                )}
              </div>

              {/* Card 2: Bảng trắng Zoom */}
              <div
                onClick={() => setShareSourceType('whiteboard')}
                className={`p-3.5 rounded-xl border-2 cursor-pointer transition flex flex-col items-center text-center relative ${
                  shareSourceType === 'whiteboard'
                    ? 'border-emerald-500 bg-emerald-950/30 shadow-lg shadow-emerald-950'
                    : 'border-slate-700 bg-[#292929] hover:border-slate-500'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-blue-400 mb-2.5 shadow">
                  <PenTool className="w-6 h-6" />
                </div>
                <h4 className="text-xs font-bold text-white">Bảng trắng Zoom</h4>
                <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                  Bảng phấn ô ly xanh để viết lời giải & vẽ hình
                </p>
                {shareSourceType === 'whiteboard' && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-emerald-500" />
                )}
              </div>

              {/* Card 3: Chiếu Đề thi PDF & Khoanh trắc nghiệm */}
              <div
                onClick={() => setShareSourceType('exam_pdf')}
                className={`p-3.5 rounded-xl border-2 cursor-pointer transition flex flex-col items-center text-center relative ${
                  shareSourceType === 'exam_pdf'
                    ? 'border-emerald-500 bg-emerald-950/30 shadow-lg shadow-emerald-950'
                    : 'border-slate-700 bg-[#292929] hover:border-slate-500'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-red-400 mb-2.5 shadow">
                  <FileText className="w-6 h-6" />
                </div>
                <h4 className="text-xs font-bold text-white">Đề thi PDF Ôn tập</h4>
                <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                  Chiếu thẳng đề Toán 7 và dùng bút đỏ khoanh câu
                </p>
                {shareSourceType === 'exam_pdf' && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-emerald-500" />
                )}
              </div>
            </div>

            {/* Chú ý hướng dẫn chia sẻ */}
            <div className="bg-[#171717] rounded-xl p-3 border border-slate-800 mb-5 text-[11px] text-slate-300 flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <b className="text-white">Mẹo chuẩn Zoom:</b> Khi bấm nút Chia sẻ, nếu chọn <i>"Màn hình máy tính"</i>, Thầy nhớ <b>click chuột vào hình màn hình thu nhỏ</b> ở giữa rồi bấm nút <b>Chia sẻ</b> của trình duyệt nhé!
              </div>
            </div>

            {/* Footer Modal: Nút Hủy và Nút Chia sẻ màu xanh */}
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleStartShareSelected}
                className="px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition shadow-lg shadow-emerald-950 flex items-center gap-1.5"
              >
                <MonitorUp className="w-4 h-4" /> Bắt đầu chia sẻ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP THÔNG TIN PHÒNG HỌC (Khi bấm vào tên phòng) */}
      {isInfoOpen && (
        <div className="absolute top-11 left-4 bg-[#222222] border border-slate-700 rounded-xl p-4 shadow-2xl z-50 text-xs w-80 space-y-2.5 animate-in fade-in zoom-in-95">
          <div className="flex items-center justify-between pb-2 border-b border-slate-700">
            <span className="font-bold text-white">Chi tiết lớp học</span>
            <span className="text-emerald-400 font-semibold">Đang diễn ra</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Chủ tọa (Host):</span>
            <span className="font-semibold text-white">Thầy Nguyễn Lương Thông</span>
          </div>
          <div className="flex justify-between items-center">
            <div>
              <span className="text-slate-400 block text-[11px]">Meeting ID:</span>
              <span className="font-mono font-bold text-slate-200">{roomId}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Mật mã:</span>
              <span className="font-mono font-bold text-slate-200">{roomPass}</span>
            </div>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Link mời học sinh:</span>
            <div className="flex items-center gap-1 mt-1">
              <input
                readOnly
                value="https://meet.jit.si/LopToanThayThong_PhongHocChung"
                className="w-full bg-[#161616] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-300"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText('https://meet.jit.si/LopToanThayThong_PhongHocChung')
                  toast.success('Đã sao chép liên kết lớp học!')
                }}
                className="p-1 bg-blue-600 hover:bg-blue-500 rounded text-white"
                title="Sao chép link"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 2. KHÔNG GIAN HỌC TRỰC TUYẾN CHÍNH ================= */}
      <div className="flex-1 relative flex overflow-hidden">
        
        {/* KHÔNG GIAN BÀI GIẢNG & VIDEO (MAIN WORKSPACE) */}
        <div className="flex-1 flex flex-col relative overflow-hidden bg-[#0d0d0d]">
          
          {/* ================= DẢI WEBCAM HỌC SINH PHÍA TRÊN (TOP GALLERY STRIP) ================= */}
          {/* Giống y hệt thanh dải camera trong ảnh chụp Zoom của Thầy */}
          <div className="h-28 bg-[#181818] border-b border-[#262626] p-1.5 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
            {participants.map(p => {
              const isSelected = p.id === spotlightId
              return (
                <div
                  key={p.id}
                  onClick={() => setSpotlightId(p.id)}
                  className={`h-full aspect-[4/3] rounded-lg relative overflow-hidden bg-[#242424] cursor-pointer transition flex flex-col justify-between p-1.5 border-2 ${
                    p.isSpeaking
                      ? 'border-emerald-500 shadow-md shadow-emerald-500/20 ring-1 ring-emerald-400'
                      : isSelected
                      ? 'border-blue-500'
                      : 'border-transparent hover:border-slate-600'
                  }`}
                >
                  {/* Video Avatar / Giả lập webcam */}
                  <div className="flex-1 flex items-center justify-center">
                    {p.isVideoOff ? (
                      <div className="w-8 h-8 rounded-full bg-slate-700 text-slate-300 flex items-center justify-center font-bold text-xs">
                        {p.name.substring(0, 1)}
                      </div>
                    ) : (
                      /* Mô phỏng khung hình học sinh ngồi học */
                      <div className="w-full h-full rounded bg-gradient-to-b from-slate-700/60 to-slate-900/90 flex flex-col items-center justify-center relative overflow-hidden">
                        {p.isTeacher ? (
                          <div className="w-10 h-10 rounded-full bg-blue-600/80 flex items-center justify-center text-white font-bold text-sm shadow">
                            👨‍🏫
                          </div>
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-slate-600/70 flex items-center justify-center text-white font-semibold text-xs">
                            {p.name.split(' ').pop()?.substring(0, 2) || 'HS'}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Icon giơ tay nếu có */}
                  {p.hasRaisedHand && (
                    <div className="absolute top-1 right-1 bg-amber-500 text-slate-950 p-0.5 rounded-full shadow animate-bounce">
                      <Hand className="w-3 h-3" />
                    </div>
                  )}

                  {/* Thanh nhãn tên học sinh ở góc dưới (Exact Zoom) */}
                  <div className="bg-black/60 backdrop-blur-sm rounded px-1.5 py-0.5 flex items-center justify-between text-[10px]">
                    <span className="truncate max-w-[70px] font-medium text-slate-200">
                      {p.name}
                    </span>
                    <button
                      onClick={e => {
                        e.stopPropagation()
                        handleToggleMute(p.id)
                      }}
                      className="ml-1"
                    >
                      {p.isMuted ? (
                        <MicOff className="w-3 h-3 text-red-500" />
                      ) : (
                        <Mic className="w-3 h-3 text-emerald-400" />
                      )}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          {/* ================= SÂN KHẤU CHÍNH (MAIN STAGE) ================= */}
          <div className="flex-1 relative flex items-center justify-center p-2 overflow-hidden">
            
            {/* 1. CHẾ ĐỘ CAMERA / SPOTLIGHT (Hoặc JITSI MEET ENGINE) */}
            {activeTab === 'video' && (
              <div className="w-full h-full rounded-2xl overflow-hidden bg-[#161616] border border-[#2b2b2b] relative flex flex-col">
                
                {/* Khi bật chia sẻ màn hình theo kiểu Zoom */}
                {isScreenSharing ? (
                  <div className="w-full h-full relative flex flex-col bg-black overflow-hidden">
                    
                    {/* THANH ĐIỀU KHIỂN CHIA SẺ NỔI TRÊN ĐẦU (FLOATING ZOOM BAR) */}
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[#1a1a1a]/95 backdrop-blur-md px-4 py-2 rounded-2xl border border-slate-700 shadow-2xl text-xs">
                      <div className="flex items-center gap-2 pr-3 border-r border-slate-700">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                        <span className="font-bold text-emerald-400">
                          {shareSourceType === 'exam_pdf' ? 'Đang chiếu Đề thi PDF' : 'Đang chia sẻ màn hình'}
                        </span>
                      </div>

                      {/* Công cụ bút vẽ chú thích (Zoom Annotate) */}
                      <button
                        onClick={() => setIsAnnotating(!isAnnotating)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition ${
                          isAnnotating ? 'bg-red-600 text-white shadow' : 'bg-slate-800 text-slate-300 hover:text-white'
                        }`}
                        title="Bút vẽ khoanh tròn lên màn hình"
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        <span>{isAnnotating ? 'Đang bật bút khoanh' : 'Bút khoanh bài'}</span>
                      </button>

                      {isAnnotating && (
                        <button
                          onClick={clearAnnotation}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px]"
                          title="Xóa vết khoanh"
                        >
                          Xóa nét
                        </button>
                      )}

                      <button
                        onClick={handleStopShare}
                        className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold transition shadow ml-1 flex items-center gap-1"
                      >
                        <PhoneOff className="w-3.5 h-3.5" /> Dừng chia sẻ (Stop Share)
                      </button>
                    </div>

                    {/* Lớp hiển thị nội dung: Hoặc Video màn hình máy tính, hoặc Đề thi PDF */}
                    {shareSourceType === 'exam_pdf' ? (
                      <div className="w-full h-full overflow-y-auto bg-slate-900 p-8 flex flex-col items-center">
                        <div className="max-w-3xl w-full bg-white text-slate-900 rounded-xl p-8 shadow-2xl relative my-6">
                          <div className="text-center pb-4 border-b-2 border-slate-800 mb-6">
                            <h2 className="text-base font-bold uppercase text-blue-900">
                              ĐỀ KIỂM TRA GIỮA KỲ 1 - MÔN TOÁN 7 (ĐỀ SỐ 2)
                            </h2>
                            <p className="text-xs text-slate-600 italic">Lớp Toán Thầy Thông — Năm học 2026 - 2027</p>
                          </div>

                          <div className="space-y-4 text-xs leading-relaxed text-slate-800">
                            <div>
                              <p className="font-bold text-slate-900">Câu 1 (0.5 điểm): Khẳng định nào sau đây là đúng?</p>
                              <div className="grid grid-cols-2 gap-2 mt-1 pl-2">
                                <div>A. Số 0 vừa là số hữu tỉ dương, vừa là số hữu tỉ âm.</div>
                                <div className="font-semibold text-emerald-800">B. Mọi số nguyên đều là số hữu tỉ. (ĐÚNG)</div>
                                <div>C. Phân số -3/5 không phải là số hữu tỉ.</div>
                                <div>D. Tập hợp các số hữu tỉ ký hiệu là N.</div>
                              </div>
                            </div>

                            <div>
                              <p className="font-bold text-slate-900">Câu 2 (0.5 điểm): Kết quả của phép tính (-2/3) + 1/6 là:</p>
                              <div className="grid grid-cols-2 gap-2 mt-1 pl-2">
                                <div>A. -1/2</div>
                                <div>B. 5/6</div>
                                <div>C. -5/6</div>
                                <div>D. -1/6</div>
                              </div>
                            </div>

                            <div>
                              <p className="font-bold text-slate-900">Câu 3 (1.0 điểm): Tính giá trị biểu thức: A = | -5/7 | + 2/7</p>
                              <p className="text-slate-600 pl-2">Lời giải: A = 5/7 + 2/7 = 7/7 = 1.</p>
                            </div>

                            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                              💡 <b>Ghi chú cho học sinh:</b> Thầy đã bật chế độ chia sẻ đề bài. Các em theo dõi trên màn hình để cùng làm và ghi đáp án vào vở.
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <video
                        ref={screenVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-contain bg-black"
                      />
                    )}

                    {/* Lớp Canvas phủ lên trên để Thầy khoanh tròn đáp án (Annotation Canvas) */}
                    <canvas
                      ref={annotCanvasRef}
                      width={1600}
                      height={900}
                      onPointerDown={handleAnnotDown}
                      onPointerMove={handleAnnotMove}
                      onPointerUp={handleAnnotUp}
                      onPointerCancel={handleAnnotUp}
                      style={{
                        pointerEvents: isAnnotating ? 'auto' : 'none',
                        cursor: isAnnotating ? 'crosshair' : 'default',
                        touchAction: 'none'
                      }}
                      className="absolute inset-0 w-full h-full z-20"
                    />

                    {/* Ô Camera thu nhỏ của Thầy ở góc dưới bên phải (Mini Picture-in-Picture chuẩn Zoom) */}
                    <div className="absolute bottom-4 right-4 z-20 w-44 aspect-video rounded-xl overflow-hidden bg-slate-900 border-2 border-emerald-500 shadow-2xl flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-base shadow">
                        👨‍🏫
                      </div>
                      <div className="absolute bottom-1 left-2 text-[10px] bg-black/60 px-1.5 py-0.5 rounded text-white font-medium">
                        Thầy Thông (Đang nói)
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Khung chiếu video học sinh / giáo viên lớn */
                  <div className="w-full h-full relative flex items-center justify-center bg-[#141414] overflow-hidden">
                    
                    {/* Tích hợp trực tiếp Jitsi Engine qua External API có điều khiển Chia sẻ màn hình */}
                    <div ref={jitsiContainerRef} className="w-full h-full" />

                    {/* Lớp phủ nhãn người nói ở góc dưới bên trái */}
                    <div className="absolute bottom-4 left-4 bg-black/70 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-700/80 flex items-center gap-2 z-10">
                      <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                      <span className="font-bold text-xs text-white">
                        {currentSpotlight.name} ({currentSpotlight.grade})
                      </span>
                      {currentSpotlight.isMuted ? (
                        <MicOff className="w-3.5 h-3.5 text-red-400" />
                      ) : (
                        <Mic className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. CHẾ ĐỘ BẢNG TRẮNG TOÁN HỌC (MATH WHITEBOARD) */}
            {activeTab === 'whiteboard' && (
              <div className="w-full h-full rounded-2xl overflow-hidden bg-[#06281e] border border-emerald-900/60 relative flex flex-col shadow-2xl">
                
                {/* Thanh công cụ bảng phấn Zoom */}
                <div className="h-12 bg-slate-900/90 border-b border-slate-800 px-4 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setIsEraser(false)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        !isEraser ? 'bg-blue-600 text-white shadow' : 'bg-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      <PenTool className="w-3.5 h-3.5" /> Bút vẽ
                    </button>
                    <button
                      onClick={() => setIsEraser(true)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        isEraser ? 'bg-blue-600 text-white shadow' : 'bg-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5" /> Tẩy xóa
                    </button>

                    <div className="h-4 w-[1px] bg-slate-700 mx-1" />

                    {/* Bảng màu phấn */}
                    <div className="flex items-center gap-1.5">
                      {['#FFFFFF', '#FFDD00', '#FF3B30', '#34C759', '#007AFF'].map(c => (
                        <button
                          key={c}
                          onClick={() => {
                            setDrawColor(c)
                            setIsEraser(false)
                            toast.success('Đã chọn Bút phấn màu!', { duration: 1000 })
                          }}
                          style={{ backgroundColor: c }}
                          className={`w-5 h-5 rounded-full transition transform hover:scale-110 ${
                            drawColor === c && !isEraser ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900 scale-110' : ''
                          }`}
                        />
                      ))}
                    </div>

                    {/* Nét vẽ */}
                    <select
                      value={drawSize}
                      onChange={e => setDrawSize(Number(e.target.value))}
                      className="bg-slate-800 border border-slate-700 text-slate-200 text-xs rounded-lg px-2 py-1 ml-2 focus:outline-none"
                    >
                      <option value="2">Nét mảnh</option>
                      <option value="3">Nét vừa</option>
                      <option value="6">Nét đậm</option>
                    </select>

                    <button
                      onClick={() => setHasGrid(!hasGrid)}
                      className={`ml-2 text-xs px-2.5 py-1 rounded-lg border transition ${
                        hasGrid ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300' : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      Lưới ô ly
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={clearCanvas}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                      title="Xóa trắng bảng"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <button
                      onClick={downloadCanvasImage}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow"
                    >
                      <Download className="w-3.5 h-3.5" /> Lưu ảnh bài giảng
                    </button>
                  </div>
                </div>

                {/* Vùng canvas vẽ hỗ trợ cả Chuột, Bút cảm ứng & Ngón tay */}
                <div className="flex-1 relative cursor-crosshair overflow-hidden bg-[#06281e]">
                  {/* Nhãn báo công cụ đang chọn */}
                  <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border border-emerald-700/60 text-[11px] text-emerald-300 font-semibold pointer-events-none z-10 flex items-center gap-1.5 shadow">
                    <span className="w-2 h-2 rounded-full animate-ping" style={{ backgroundColor: isEraser ? '#FF3B30' : drawColor }} />
                    {isEraser ? 'Đang chọn: TẨY XÓA BẢNG' : 'Đang chọn: BÚT VẼ (PHẤN VIẾT)'}
                  </div>

                  <canvas
                    ref={canvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    style={{ touchAction: 'none' }}
                    className="w-full h-full block"
                  />
                </div>
              </div>
            )}

            {/* 3. CHẾ ĐỘ TÀI LIỆU BUỔI HỌC */}
            {activeTab === 'document' && (
              <div className="w-full h-full rounded-2xl overflow-hidden bg-[#161616] border border-[#2b2b2b] p-6 overflow-y-auto">
                <div className="max-w-2xl mx-auto space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <FileText className="w-5 h-5 text-blue-400" /> TÀI LIỆU & ĐỀ BÀI BUỔI HỌC
                    </h3>
                    <span className="text-xs text-slate-400">Tất cả các khối</span>
                  </div>

                  <div className="grid gap-3">
                    <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700/80 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-red-950/60 border border-red-800 text-red-400 flex items-center justify-center font-bold text-xs">
                          PDF
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-200">Đề Ôn Tập Giữa Kì 1 - Toán 7 (Đề số 2)</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">Thời gian làm bài: 45 phút • Kèm barem hướng dẫn</p>
                        </div>
                      </div>
                      <a
                        href="/LOP_7/ĐỀ CÁC TRƯỜNG/ON GK1 THACH_LINH/DE2/DAP_AN_ON_GK1_TOAN_7_THACH_LINH_DE2.md"
                        target="_blank"
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 transition"
                      >
                        <Download className="w-3.5 h-3.5" /> Xem đề
                      </a>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700/80 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-950/60 border border-blue-800 text-blue-400 flex items-center justify-center font-bold text-xs">
                          DOC
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-200">Công Thức Hình Học Phẳng & Số Hữu Tỉ</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">Tài liệu tra cứu nhanh công thức trọng tâm</p>
                        </div>
                      </div>
                      <button
                        onClick={() => toast.success('Đang mở tài liệu công thức...')}
                        className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold flex items-center gap-1 transition"
                      >
                        <Download className="w-3.5 h-3.5" /> Tải về
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Hiệu ứng emoji bay qua màn hình khi có reaction */}
            {floatingEmojis.map(item => (
              <div
                key={item.id}
                style={{ left: `${item.x}%` }}
                className="absolute bottom-10 text-4xl animate-bounce pointer-events-none transition-all duration-1000 z-30 opacity-90"
              >
                {item.emoji}
              </div>
            ))}
          </div>
        </div>

        {/* ================= 3. SIDEBAR PHẢI: PARTICIPANTS (NGƯỜI THAM GIA) ================= */}
        {isParticipantsOpen && (
          <aside className="w-80 bg-[#1e1e1e] border-l border-[#2e2e2e] flex flex-col z-20 shrink-0 animate-in slide-in-from-right duration-150">
            {/* Header Danh sách */}
            <div className="p-3 border-b border-[#2e2e2e] flex items-center justify-between bg-[#191919]">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-400" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  Người tham gia ({participants.length})
                </h3>
              </div>
              <button
                onClick={() => setIsParticipantsOpen(false)}
                className="text-slate-400 hover:text-white text-xs px-2 py-0.5 rounded"
              >
                Đóng
              </button>
            </div>

            {/* Danh sách học sinh */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1 text-xs">
              {participants.map(p => (
                <div
                  key={p.id}
                  className="p-2 rounded-lg hover:bg-[#282828] flex items-center justify-between transition group"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <div className="w-7 h-7 rounded-full bg-slate-700 text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {p.isTeacher ? '👨‍🏫' : p.name.substring(0, 1)}
                    </div>
                    <div className="truncate">
                      <div className="font-semibold text-slate-200 truncate flex items-center gap-1.5">
                        <span>{p.name}</span>
                        {p.isTeacher && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-900/60 text-blue-300 border border-blue-700/60">
                            Host
                          </span>
                        )}
                        {p.hasRaisedHand && (
                          <span className="text-amber-400 animate-bounce">✋</span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 block">{p.grade}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleToggleMute(p.id)}
                      className="p-1 rounded hover:bg-slate-700 text-slate-300"
                      title={p.isMuted ? 'Bật mic' : 'Tắt mic'}
                    >
                      {p.isMuted ? (
                        <MicOff className="w-3.5 h-3.5 text-red-400" />
                      ) : (
                        <Mic className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                    </button>
                    <button
                      onClick={() => {
                        setParticipants(prev =>
                          prev.map(item => (item.id === p.id ? { ...item, isVideoOff: !item.isVideoOff } : item))
                        )
                      }}
                      className="p-1 rounded hover:bg-slate-700 text-slate-300"
                      title={p.isVideoOff ? 'Yêu cầu mở camera' : 'Tắt camera'}
                    >
                      {p.isVideoOff ? (
                        <VideoOff className="w-3.5 h-3.5 text-red-400" />
                      ) : (
                        <VideoIcon className="w-3.5 h-3.5 text-slate-300" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Nút hành động quyền Host: Tắt tiếng tất cả (Mute All) */}
            {isTeacher && (
              <div className="p-3 border-t border-[#2e2e2e] bg-[#191919] flex items-center justify-between gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText('https://meet.jit.si/LopToanThayThong_PhongHocChung')
                    toast.success('Đã sao chép link mời!')
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition text-center"
                >
                  Mời vào lớp
                </button>
                <button
                  onClick={handleMuteAll}
                  className="flex-1 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition text-center shadow"
                >
                  Tắt tiếng tất cả
                </button>
              </div>
            )}
          </aside>
        )}

        {/* ================= 4. SIDEBAR PHẢI: CHAT (TRÒ CHUYỆN) ================= */}
        {isChatOpen && (
          <aside className="w-80 bg-[#1e1e1e] border-l border-[#2e2e2e] flex flex-col z-20 shrink-0 animate-in slide-in-from-right duration-150">
            {/* Header Chat */}
            <div className="p-3 border-b border-[#2e2e2e] flex items-center justify-between bg-[#191919]">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-400" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  Trò chuyện trong cuộc họp
                </h3>
              </div>
              <button
                onClick={() => setIsChatOpen(false)}
                className="text-slate-400 hover:text-white text-xs px-2 py-0.5 rounded"
              >
                Đóng
              </button>
            </div>

            {/* Vùng tin nhắn */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
              {chatMessages.map(msg => (
                <div
                  key={msg.id}
                  className={`p-2.5 rounded-xl border ${
                    msg.isTeacher
                      ? 'bg-blue-950/40 border-blue-800/60'
                      : 'bg-[#292929] border-slate-700/60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`font-bold ${msg.isTeacher ? 'text-blue-300' : 'text-slate-200'}`}>
                      {msg.sender}
                    </span>
                    <span className="text-[10px] text-slate-500">{msg.time}</span>
                  </div>
                  <p className="text-slate-300 text-xs leading-relaxed break-words">{msg.text}</p>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Khung nhập tin nhắn */}
            <form onSubmit={handleSendChat} className="p-2.5 border-t border-[#2e2e2e] bg-[#191919] flex items-center gap-2">
              <input
                type="text"
                placeholder="Gửi tin nhắn cho mọi người..."
                value={inputMsg}
                onChange={e => setInputMsg(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-[#2b2b2b] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={!inputMsg.trim()}
                className="p-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white transition shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </aside>
        )}
      </div>

      {/* ================= 5. THANH ĐIỀU KHIỂN CHUẨN ZOOM Ở CẠNH DƯỚI (BOTTOM ZOOM TOOLBAR) ================= */}
      {/* Đây là linh hồn của giao diện Zoom với các nút đặc trưng trong ảnh của Thầy */}
      <footer className="h-16 bg-[#181818] border-t border-[#2b2b2b] px-4 flex items-center justify-between z-30 shrink-0">
        
        {/* Nhóm Trái: Audio & Video */}
        <div className="flex items-center gap-2">
          {/* Nút Audio / Mic */}
          <button
            onClick={() => {
              setIsMuted(!isMuted)
              handleToggleMute('teacher')
              jitsiApiRef.current?.executeCommand('toggleAudio')
            }}
            className="flex flex-col items-center justify-center w-14 h-12 rounded-lg hover:bg-[#2b2b2b] text-slate-300 hover:text-white transition group relative"
          >
            {isMuted ? (
              <MicOff className="w-5 h-5 text-red-500 mb-0.5" />
            ) : (
              <Mic className="w-5 h-5 text-slate-200 mb-0.5 group-hover:text-emerald-400" />
            )}
            <span className="text-[10px] font-medium leading-none">
              {isMuted ? 'Bật Mic' : 'Tắt Mic'}
            </span>
          </button>

          {/* Nút Video / Camera */}
          <button
            onClick={() => {
              setIsVideoOff(!isVideoOff)
              jitsiApiRef.current?.executeCommand('toggleVideo')
            }}
            className="flex flex-col items-center justify-center w-14 h-12 rounded-lg hover:bg-[#2b2b2b] text-slate-300 hover:text-white transition group"
          >
            {isVideoOff ? (
              <VideoOff className="w-5 h-5 text-red-500 mb-0.5" />
            ) : (
              <VideoIcon className="w-5 h-5 text-slate-200 mb-0.5 group-hover:text-blue-400" />
            )}
            <span className="text-[10px] font-medium leading-none">
              {isVideoOff ? 'Bật Camera' : 'Tắt Camera'}
            </span>
          </button>
        </div>

        {/* Nhóm Giữa: Participants, Chat, React, Share (Xanh lá), Host tools, Whiteboard */}
        <div className="flex items-center gap-1 sm:gap-2">
          
          {/* Nút Người tham gia (Participants) có badge số lượng */}
          <button
            onClick={() => {
              setIsParticipantsOpen(!isParticipantsOpen)
              setIsChatOpen(false)
            }}
            className={`flex flex-col items-center justify-center w-16 h-12 rounded-lg hover:bg-[#2b2b2b] transition relative ${
              isParticipantsOpen ? 'bg-[#2b2b2b] text-blue-400' : 'text-slate-300 hover:text-white'
            }`}
          >
            <div className="relative mb-0.5">
              <Users className="w-5 h-5" />
              <span className="absolute -top-1 -right-2 bg-blue-600 text-white text-[9px] font-bold px-1 rounded-full">
                {participants.length}
              </span>
            </div>
            <span className="text-[10px] font-medium leading-none">Học sinh</span>
          </button>

          {/* Nút Trò chuyện (Chat) */}
          <button
            onClick={() => {
              setIsChatOpen(!isChatOpen)
              setIsParticipantsOpen(false)
            }}
            className={`flex flex-col items-center justify-center w-14 h-12 rounded-lg hover:bg-[#2b2b2b] transition ${
              isChatOpen ? 'bg-[#2b2b2b] text-blue-400' : 'text-slate-300 hover:text-white'
            }`}
          >
            <MessageSquare className="w-5 h-5 mb-0.5" />
            <span className="text-[10px] font-medium leading-none">Chat</span>
          </button>

          {/* Nút Cảm xúc & Giơ tay (Reactions) */}
          <div className="relative">
            <button
              onClick={() => setIsReactionsOpen(!isReactionsOpen)}
              className="flex flex-col items-center justify-center w-14 h-12 rounded-lg hover:bg-[#2b2b2b] text-slate-300 hover:text-white transition"
            >
              <Smile className="w-5 h-5 mb-0.5" />
              <span className="text-[10px] font-medium leading-none">Cảm xúc</span>
            </button>

            {/* Menu Reactions dạng popover */}
            {isReactionsOpen && (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-[#252525] border border-slate-700 rounded-2xl p-2 shadow-2xl flex items-center gap-2 z-50">
                <button
                  onClick={handleRaiseHand}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold hover:bg-amber-500/30 flex items-center gap-1 transition"
                >
                  <Hand className="w-4 h-4" /> Giơ tay
                </button>
                <div className="h-4 w-[1px] bg-slate-700" />
                {['👏', '❤️', '👍', '🎉', '😮', '😂'].map(emoji => (
                  <button
                    key={emoji}
                    onClick={() => sendReaction(emoji)}
                    className="text-xl p-1.5 hover:scale-125 transition transform"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* NÚT XANH LÁ ĐẶC TRƯNG CỦA ZOOM: CHIA SẺ MÀN HÌNH (SHARE SCREEN) */}
          <button
            onClick={handleShareScreen}
            className={`flex flex-col items-center justify-center px-3 h-12 rounded-lg transition ${
              isScreenSharing
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/60'
            }`}
          >
            <MonitorUp className="w-5 h-5 mb-0.5" />
            <span className="text-[10px] font-bold leading-none">
              {isScreenSharing ? 'Dừng chia sẻ' : 'Chia sẻ'}
            </span>
          </button>

          {/* Nút Bảng trắng (Whiteboard) */}
          <button
            onClick={() => setActiveTab(activeTab === 'whiteboard' ? 'video' : 'whiteboard')}
            className={`flex flex-col items-center justify-center w-16 h-12 rounded-lg hover:bg-[#2b2b2b] transition ${
              activeTab === 'whiteboard' ? 'bg-[#2b2b2b] text-blue-400' : 'text-slate-300 hover:text-white'
            }`}
          >
            <PenTool className="w-5 h-5 mb-0.5" />
            <span className="text-[10px] font-medium leading-none">Bảng trắng</span>
          </button>

          {/* Nút Quyền Host (Host tools - Chỉ hiện cho Thầy) */}
          {isTeacher && (
            <div className="relative">
              <button
                onClick={() => setIsHostToolsOpen(!isHostToolsOpen)}
                className="flex flex-col items-center justify-center w-16 h-12 rounded-lg hover:bg-[#2b2b2b] text-slate-300 hover:text-white transition"
              >
                <Shield className="w-5 h-5 text-emerald-400 mb-0.5" />
                <span className="text-[10px] font-medium leading-none">Bảo mật</span>
              </button>

              {/* Menu Host Tools */}
              {isHostToolsOpen && (
                <div className="absolute bottom-14 right-0 w-64 bg-[#242424] border border-slate-700 rounded-2xl p-3 shadow-2xl z-50 text-xs space-y-2">
                  <div className="font-bold text-white pb-2 border-b border-slate-700 flex items-center justify-between">
                    <span>Quyền bảo mật của Thầy</span>
                    <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  </div>

                  <label className="flex items-center justify-between p-1.5 hover:bg-[#2e2e2e] rounded-lg cursor-pointer">
                    <span className="text-slate-300">Khóa phòng học</span>
                    <input
                      type="checkbox"
                      checked={isRoomLocked}
                      onChange={e => {
                        setIsRoomLocked(e.target.checked)
                        toast(e.target.checked ? 'Đã khóa phòng học' : 'Đã mở khóa phòng học')
                      }}
                      className="rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between p-1.5 hover:bg-[#2e2e2e] rounded-lg cursor-pointer">
                    <span className="text-slate-300">Cho phép học sinh chia sẻ</span>
                    <input
                      type="checkbox"
                      checked={allowStudentShare}
                      onChange={e => setAllowStudentShare(e.target.checked)}
                      className="rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between p-1.5 hover:bg-[#2e2e2e] rounded-lg cursor-pointer">
                    <span className="text-slate-300">Cho phép học sinh chat</span>
                    <input
                      type="checkbox"
                      checked={allowStudentChat}
                      onChange={e => setAllowStudentChat(e.target.checked)}
                      className="rounded"
                    />
                  </label>

                  <button
                    onClick={() => {
                      handleMuteAll()
                      setIsHostToolsOpen(false)
                    }}
                    className="w-full mt-2 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition"
                  >
                    Tắt tiếng tất cả học sinh
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Nhóm Phải: Nút đỏ Kết thúc cuộc họp (End Meeting) */}
        <div>
          <button
            onClick={() => {
              if (window.confirm('Thầy có chắc chắn muốn kết thúc buổi dạy không?')) {
                navigate('/')
                toast('Đã kết thúc buổi học!')
              }
            }}
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition shadow-lg shadow-red-950 flex items-center gap-1.5"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Kết thúc</span>
          </button>
        </div>
      </footer>
    </div>
  )
}
