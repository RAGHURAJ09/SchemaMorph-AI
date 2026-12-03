import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { verifyTwoFactor } from '../api/client'
import useAuthStore from '../store/authStore'
import FloatingNav from '../components/FloatingNav'
import Background3D from '../components/Background3D'

const EyeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)

const EyeOffIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
)

export default function TwoFactorVerify() {
  const [code, setCode] = useState('')
  const [showCode, setShowCode] = useState(false)
  const [loading, setLoading] = useState(false)
  const [autoFocus, setAutoFocus] = useState(true)

  const navigate = useNavigate()
  const tempToken = useAuthStore((state) => state.tempToken)
  const setToken = useAuthStore((state) => state.setToken)
  const setUser = useAuthStore((state) => state.setUser)
  const clear2fa = useAuthStore((state) => state.clear2fa)

  // Redirect if no temp token (user arrived here without logging in first)
  useEffect(() => {
    if (!tempToken) {
      toast.error('Session expired. Please log in again.')
      navigate('/login', { replace: true })
    }
    setAutoFocus(false)
  }, [tempToken, navigate])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!code || code.length < 6) {
      toast.error('Please enter a valid 6-digit code.')
      return
    }
    setLoading(true)
    try {
      const data = await verifyTwoFactor(tempToken, code)
      setToken(data.access_token)
      clear2fa()
      toast.success('Two-factor authentication verified!')
      navigate('/upload', { replace: true })
    } catch (err) {
      if (!err.response) {
        toast.error('Cannot connect to backend server. Please verify the server is running on port 8000.')
      } else if (err.response.status === 401) {
        toast.error(err.response.data?.detail || 'Invalid two-factor code.')
        setCode('')
      } else {
        toast.error(err.response?.data?.detail || 'Failed to verify 2FA code')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleResend = () => {
    toast.error('Please log in again to request a new session.')
    navigate('/login', { replace: true })
  }

  return (
    <div style={{ minHeight:'100vh', background:'transparent', display:'flex', alignItems:'center', justifyContent:'center', padding:'24px', paddingTop:'86px', fontFamily:'Inter,system-ui,sans-serif', position:'relative' }}>
      <Background3D speedMultiplier={2} enableScroll={false} />
      <FloatingNav />
      <div style={{ maxWidth:430, width:'100%', background:'rgba(9, 13, 24, 0.75)', backdropFilter:'blur(24px)', WebkitBackdropFilter:'blur(24px)', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:18, padding:'38px 30px', boxSizing:'border-box', boxShadow:'0 20px 50px rgba(0, 0, 0, 0.5), 0 0 35px rgba(29, 158, 117, 0.12)', position:'relative', zIndex:1 }}>
        <div style={{ textAlign:'center', marginBottom:28 }}>
          <div style={{ width:40, height:40, borderRadius:10, background:'#1D9E75', display:'inline-flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:700, color:'#fff', fontFamily:'Space Grotesk,sans-serif', marginBottom:14 }}>S</div>
          <h1 style={{ fontFamily:'Space Grotesk,sans-serif', fontSize:24, fontWeight:700, color:'#fff', margin:'0 0 6px' }}>Two-Factor Authentication</h1>
          <p style={{ fontSize:13, color:'rgba(255,255,255,0.45)', margin:0 }}>Enter the 6-digit code from your authenticator app</p>
        </div>

        <form onSubmit={handleSubmit}>
          {/* 2FA Code Input */}
          <div style={{ marginBottom:24 }}>
            <label style={{ display:'block', fontSize:12, fontWeight:600, color:'rgba(255,255,255,0.7)', marginBottom:6, fontFamily:'Space Grotesk,sans-serif' }}>Verification Code</label>
            <div style={{ position:'relative', width:'100%' }}>
              <input
                autoFocus={autoFocus}
                type={showCode ? 'text' : 'password'}
                maxLength="8"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\s/g, ''))}
                style={{ width:'100%', padding:'11px 40px 11px 14px', background:'rgba(255,255,255,0.04)', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:10, fontSize:16, letterSpacing:'2px', color:'#fff', outline:'none', transition:'border-color 0.2s', fontFamily:'Inter,sans-serif', boxSizing:'border-box' }}
                placeholder="123456"
              />
              <button
                type="button"
                onClick={() => setShowCode(!showCode)}
                title={showCode ? 'Hide code' : 'Show code'}
                style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', background:'transparent', border:'none', color:'rgba(255,255,255,0.4)', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', padding:4 }}
              >
                {showCode ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>

            <div style={{ marginTop:10, display:'flex', gap:8, justifyContent:'center', fontSize:11, color:'rgba(255,255,255,0.4)', flexWrap:'wrap' }}>
              <span style={{ color:'#1D9E75', fontWeight:500 }}>💡</span>
              <span>Use your authenticator app (Google Authenticator, Authy, etc.)</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || code.length < 6}
            style={{ width:'100%', padding:'13px', background:'#1D9E75', color:'#fff', border:'none', borderRadius:10, fontSize:14, fontWeight:600, fontFamily:'Space Grotesk,sans-serif', cursor:loading?'not-allowed':'pointer', opacity:loading?0.7:1, transition:'all 0.2s', boxShadow: '0 4px 14px rgba(29,158,117,0.3)' }}
          >
            {loading ? 'Verifying...' : 'Verify Code'}
          </button>

          <div style={{ marginTop:16, paddingTop:14, borderTop:'0.5px solid rgba(255,255,255,0.1)', fontSize:11, color:'rgba(255,255,255,0.45)' }}>
            <p style={{ margin:0, marginBottom:6 }}>Don't have access to your authenticator app?</p>
            <button
              type="button"
              onClick={handleResend}
              style={{ background:'transparent', border:'none', color:'#1D9E75', cursor:'pointer', fontSize:11, fontWeight:600, padding:0, textDecoration:'underline' }}
            >
              Log in again
            </button>
          </div>
        </form>

        <p style={{ marginTop:22, textAlign:'center', fontSize:13, color:'rgba(255,255,255,0.45)' }}>
          Having trouble?{' '}
          <Link to="/login" style={{ color:'#1D9E75', textDecoration:'none', fontWeight:600 }}>Restart login</Link>
        </p>
      </div>
    </div>
  )
}
