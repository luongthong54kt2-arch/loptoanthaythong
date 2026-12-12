const SUPABASE_URL = 'https://jpfnuqanqbonienosxdp.supabase.co'
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpwZm51cWFucWJvbmllbm9zeGRwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY0OTgzNDgsImV4cCI6MjEwMjA3NDM0OH0.uq_rwjepwJC3QmTZSIL7XpI4HAFbWMilmaRtYWqlics'

const NOTE_TEXT =
  'LƯU Ý: Khi chụp xong cắt ảnh góc cạnh thật đẹp rồi gửi vào đường link đúng tên học sinh.'

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function isBtvnCollection(col) {
  if (!col) return true
  if (col.collection_type === 'btvn') return true
  if (col.collection_type === 'thi') return false
  const t = String(col.title || '').toLowerCase()
  return t.includes('btvn') || t.includes('bài tập về nhà') || t.includes('bai tap ve nha')
}

export default async function handler(req, res) {
  const nop = String(req.query?.nop || '').trim().toUpperCase()

  let title = 'THU PHIẾU BÀI TẬP VỀ NHÀ'
  let description = NOTE_TEXT

  if (nop) {
    try {
      const apiUrl = `${SUPABASE_URL}/rest/v1/phieu_collections?short_code=eq.${encodeURIComponent(
        nop
      )}&select=title,class_name,collection_type,description&limit=1`

      const resp = await fetch(apiUrl, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      })

      if (resp.ok) {
        const rows = await resp.json()
        const col = rows?.[0]
        if (col) {
          const isBtvn = isBtvnCollection(col)
          const prefix = isBtvn ? 'THU PHIẾU BÀI TẬP VỀ NHÀ' : 'THU PHIẾU THI'
          title = col.class_name ? `${prefix} - ${col.class_name}` : prefix
          description = NOTE_TEXT
        }
      }
    } catch (err) {
      console.error('thi-preview lookup error:', err)
    }
  } else {
    title = 'Lớp Toán Thầy Thông – Phòng thi & Nộp phiếu'
    description = 'Lớp Toán Thầy Thông – Nộp bài và làm bài trực tuyến.'
  }

  const safeTitle = escapeHtml(title)
  const safeDesc = escapeHtml(description)
  const metaTags = `
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />`

  // Lấy chính file index.html đã build để Zalo in-app browser vẫn chạy React app bình thường
  try {
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'loptoanthaythong.vercel.app'
    const proto = req.headers['x-forwarded-proto'] || 'https'
    const indexResp = await fetch(`${proto}://${host}/index.html`)
    if (indexResp.ok) {
      let html = await indexResp.text()
      html = html.replace(/<title>[\s\S]*?<\/title>/i, metaTags.trim())
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
      return res.status(200).send(html)
    }
  } catch (err) {
    console.error('thi-preview index.html fetch error:', err)
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  return res.status(200).send(`<!DOCTYPE html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${metaTags}
  </head>
  <body>
    <p>Đang tải trang nộp bài...</p>
  </body>
</html>`)
}
