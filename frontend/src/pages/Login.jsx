import { useState, useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { login, loginWithGoogle, getGoogleLoginUrl } from '../api/client'
import { GoogleLogin } from '@react-oauth/google'
import useAuthStore from '../store/authStore'
import FloatingNav from '../components/FloatingNav'
import Background3D from '../components/Background3D'
import Captcha from '../components/Captcha'
// Eye icons for show/hide password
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

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const captchaRef = useRef(null)
  
  const navigate = useNavigate()
  const token = useAuthStore((state) => state.token)
  const setToken = useAuthStore((state) => state.setToken)
  const setUser = useAuthStore((state) => state.setUser)
  const setTempToken = useAuthStore((state) => state.setTempToken)
  const setRequires2fa = useAuthStore((state) => state.setRequires2fa)

  // If already logged in, redirect to upload
  useEffect(() => {
    if (token) {
      navigate('/upload', { replace: true })
    }
  }, [token, navigate])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      toast.error('Please enter both email and password.')
      return
    }
    if (!captchaRef.current?.validate()) {
      toast.error('Please enter the correct CAPTCHA code.')
      return
    }
    setLoading(true)
    try {
      const data = await login(email, password)

      // Two-factor authentication required: issue a temp token and show the 2FA screen
      if (data.requires_2fa) {
        setTempToken(data.temp_token)
        setRequires2fa(true)
        setUser({ email: email.trim().toLowerCase() })
        toast.success('Password verified. Please enter your 2FA code.')
        navigate('/2fa-verify')
        return
      }

      setToken(data.access_token)
      setUser({ email: email.trim().toLowerCase() })
      toast.success('Logged in successfully!')
      navigate('/upload')
    } catch (err) {
      if (!err.response) {
        toast.error('Cannot connect to backend server. Please verify the server is running on port 8000.')
      } else if (err.response.status === 401) {
        toast.error(err.response.data?.detail || 'Invalid email or password.')
      } else {
        toast.error(err.response?.data?.detail || 'Failed to login')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleSuccess = async (credentialResponse) => {
    setLoading(true)
    try {
      const data = await loginWithGoogle(credentialResponse.credential)

      if (data.requires_2fa) {
        setTempToken(data.temp_token)
        setRequires2fa(true)
        setUser({ email: data.email })
        toast.success('Google account verified. Please enter your 2FA code.')
        navigate('/2fa-verify')
        return
      }

      setToken(data.access_token)
      setUser({ email: data.email })
      toast.success('Logged in with Google successfully!')
      navigate('/upload')
    } catch (err) {
      if (!err.response) {
        toast.error('Cannot connect to backend server. Please verify the server is running on port 8000.')
      } else {
        toast.error(err.response?.data?.detail || 'Google login failed')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleError = () => {
    toast.error('Google login was cancelled or failed.')
  }

  const handleGoogleRedirect = async () => {
    setLoading(true)
    try {
      const authUrl = await getGoogleLoginUrl()
      window.location.href = authUrl
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not start Google sign-in.')
      setLoading(false)
    }
  }


  return (
    <div style={{ minHeight:'100vh', background:'transparent', display:'flex', alignItems:'center', justifyContent:'center', padding:'24px', paddingTop:'86px', fontFamily:'Inter,system-ui,sans-serif', position:'relative' }}>
      <Background3D speedMultiplier={2} enableScroll={false} />
      <FloatingNav />
      <div style={{ maxWidth:430, width:'100%', background:'rgba(9, 13, 24, 0.75)', backdropFilter:'blur(24px)', WebkitBackdropFilter:'blur(24px)', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:18, padding:'38px 30px', boxSizing:'border-box', boxShadow:'0 20px 50px rgba(0, 0, 0, 0.5), 0 0 35px rgba(29, 158, 117, 0.12)', position:'relative', zIndex:1 }}>
        <div style={{ textAlign:'center', marginBottom:28 }}>
          <div style={{ width:40, height:40, borderRadius:10, background:'#1D9E75', display:'inline-flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:700, color:'#fff', fontFamily:'Space Grotesk,sans-serif', marginBottom:14 }}>S</div>
          <h1 style={{ fontFamily:'Space Grotesk,sans-serif', fontSize:24, fontWeight:700, color:'#fff', margin:'0 0 6px' }}>Welcome Back</h1>
          <p style={{ fontSize:13, color:'rgba(255,255,255,0.45)', margin:0 }}>Log in to your SchemaMorph AI account</p>
        </div>
        
        <form onSubmit={handleSubmit}>
          {/* Email Address */}
          <div style={{ marginBottom:20 }}>
            <label style={{ display:'block', fontSize:12, fontWeight:600, color:'rgba(255,255,255,0.7)', marginBottom:6, fontFamily:'Space Grotesk,sans-serif' }}>Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{ width:'100%', padding:'11px 14px', background:'rgba(255,255,255,0.04)', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:10, fontSize:14, color:'#fff', outline:'none', transition:'border-color 0.2s', fontFamily:'Inter,sans-serif', boxSizing:'border-box' }}
              placeholder="you@example.com"
            />
          </div>
          
          {/* Password Box */}
          <div style={{ marginBottom:24 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
              <label style={{ fontSize:12, fontWeight:600, color:'rgba(255,255,255,0.7)', fontFamily:'Space Grotesk,sans-serif' }}>Password</label>
              <span style={{ fontSize:11, color:'#1D9E75', fontWeight:500 }}>Secure Hashing Enforced</span>
            </div>
            <div style={{ position:'relative', width:'100%' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ width:'100%', padding:'11px 40px 11px 14px', background:'rgba(255,255,255,0.04)', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:10, fontSize:14, color:'#fff', outline:'none', transition:'border-color 0.2s', fontFamily:'Inter,sans-serif', boxSizing:'border-box' }}
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                title={showPassword ? 'Hide password' : 'Show password'}
                style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', background:'transparent', border:'none', color:'rgba(255,255,255,0.4)', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', padding:4 }}
              >
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>

            {/* Helper notice */}
            <div
              style={{
                marginTop: 8,
                padding: '8px 12px',
                background: 'rgba(255, 255, 255, 0.025)',
                border: '0.5px solid rgba(255, 255, 255, 0.08)',
                borderRadius: 8,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span style={{ color: '#1D9E75', fontSize: 13 }}>🔒</span>
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', lineHeight: 1.4 }}>
                Enter the password created during sign up (case-sensitive).
              </span>
            </div>
          </div>

            {/* Security CAPTCHA */}
            <div style={{ marginTop: 18, marginBottom: 22 }}>
              <Captcha ref={captchaRef} />
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{ width:'100%', padding:'13px', background:'#1D9E75', color:'#fff', border:'none', borderRadius:10, fontSize:14, fontWeight:600, fontFamily:'Space Grotesk,sans-serif', cursor:loading?'not-allowed':'pointer', opacity:loading?0.7:1, transition:'all 0.2s', boxShadow: '0 4px 14px rgba(29,158,117,0.3)' }}
            >
              {loading ? 'Logging in...' : 'Log In'}
            </button>

            {/* Divider */}
            <div style={{ marginTop: 20, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1, height: '0.5px', background: 'rgba(255,255,255,0.08)' }} />
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', whiteSpace: 'nowrap' }}>Or continue with</span>
              <div style={{ flex: 1, height: '0.5px', background: 'rgba(255,255,255,0.08)' }} />
            </div>

            {/* Google Sign-In */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, width: '100%' }}>
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={handleGoogleError}
                theme="filled_black"
                size="large"
                shape="rectangular"
                text="continue_with"
                width="368"
              />
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleRedirect}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'rgba(255,255,255,0.55)',
                  fontSize: 12,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  textDecoration: 'underline',
                  padding: '2px 4px',
                }}
              >
                {loading ? 'Redirecting to Google...' : 'Popup blocked? Use Google redirect instead'}
              </button>
            </div>

        </form>

        <p style={{ marginTop:22, textAlign:'center', fontSize:13, color:'rgba(255,255,255,0.45)' }}>
          Don't have an account?{' '}
          <Link to="/register" style={{ color:'#1D9E75', textDecoration:'none', fontWeight:600 }}>Sign up</Link>
        </p>
      </div>
    </div>
  )
}
