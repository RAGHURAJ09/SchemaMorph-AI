import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import useAuthStore from '../store/authStore'
import FloatingNav from '../components/FloatingNav'
import Background3D from '../components/Background3D'

export default function GoogleCallback() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const setToken = useAuthStore((state) => state.setToken)
  const setUser = useAuthStore((state) => state.setUser)
  const setTempToken = useAuthStore((state) => state.setTempToken)
  const setRequires2fa = useAuthStore((state) => state.setRequires2fa)

  useEffect(() => {
    const accessToken = searchParams.get('access_token')
    const requires2fa = searchParams.get('requires_2fa')
    const tempToken = searchParams.get('temp_token')
    const email = searchParams.get('email')

    if (accessToken) {
      setToken(accessToken)
      setUser({ email: email || '' })
      toast.success('Logged in with Google successfully!')
      navigate('/upload', { replace: true })
    } else if (requires2fa === 'true' && tempToken) {
      setTempToken(tempToken)
      setRequires2fa(true)
      setUser({ email: email || '' })
      toast.success('Google account verified. Please enter your 2FA code.')
      navigate('/2fa-verify', { replace: true })
    } else {
      toast.error('Google login callback: no token received.')
      navigate('/login', { replace: true })
    }
  }, [searchParams, navigate, setToken, setUser, setTempToken, setRequires2fa])

  return (
    <div style={{ minHeight:'100vh', background:'transparent', display:'flex', alignItems:'center', justifyContent:'center', padding:'24px', paddingTop:'86px', fontFamily:'Inter,system-ui,sans-serif', position:'relative' }}>
      <Background3D speedMultiplier={2} enableScroll={false} />
      <FloatingNav />
      <div style={{ maxWidth:430, width:'100%', background:'rgba(9, 13, 24, 0.75)', backdropFilter:'blur(24px)', WebkitBackdropFilter:'blur(24px)', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:18, padding:'38px 30px', boxSizing:'border-box', boxShadow:'0 20px 50px rgba(0, 0, 0, 0.5), 0 0 35px rgba(29, 158, 117, 0.12)', position:'relative', zIndex:1, textAlign:'center' }}>
        <div style={{ width:40, height:40, borderRadius:10, background:'#1D9E75', display:'inline-flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:700, color:'#fff', fontFamily:'Space Grotesk,sans-serif', marginBottom:14 }}>S</div>
        <h1 style={{ fontFamily:'Space Grotesk,sans-serif', fontSize:24, fontWeight:700, color:'#fff', margin:'0 0 6px' }}>Signing in with Google…</h1>
        <p style={{ fontSize:13, color:'rgba(255,255,255,0.45)', margin:0 }}>Please wait while we complete your sign-in.</p>
      </div>
    </div>
  )
}
