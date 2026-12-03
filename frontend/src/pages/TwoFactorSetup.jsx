import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import QRCode from 'qrcode'
import {
  getTwoFactorStatus,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
} from '../api/client'
import useAuthStore from '../store/authStore'
import FloatingNav from '../components/FloatingNav'
import Background3D from '../components/Background3D'

export default function TwoFactorSetup() {
  const [status, setStatus] = useState({ is_enabled: false })
  const [step, setStep] = useState(status.is_enabled ? 'manage' : 'intro') // 'intro' | 'scan' | 'verify' | 'backup' | 'manage'
  const [secret, setSecret] = useState('')
  const [provisioningUri, setProvisioningUri] = useState('')
  const [qrCodeSvg, setQrCodeSvg] = useState(null)
  const [code, setCode] = useState('')
  const [disablePwd, setDisablePwd] = useState('')
  const [backupCodes, setBackupCodes] = useState([])
  const [loading, setLoading] = useState(false)
  const [disabling, setDisabling] = useState(false)

  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)

  const fetchStatus = async () => {
    try {
      const data = await getTwoFactorStatus()
      setStatus(data)
      if (data.is_enabled) setStep('manage')
    } catch (err) {
      toast.error('Failed to load 2FA status.')
    }
  }

  useEffect(() => {
    fetchStatus()
  }, [])

  // Generate QR code SVG client-side when the provisioning URI is available
  useEffect(() => {
    if (!provisioningUri) return
    let cancelled = false
    QRCode.toString(provisioningUri, { type: 'svg', margin: 2, width: 260 }, (err, svg) => {
      if (err || cancelled) return
      setQrCodeSvg(svg)
    })
    return () => { cancelled = true }
  }, [provisioningUri])

  const handleSetup = async () => {
    setLoading(true)
    try {
      const data = await setupTwoFactor()
      setSecret(data.secret)
      setProvisioningUri(data.provisioning_uri)
      setStep('scan')
      toast.success('Secret generated. Scan the QR code with your authenticator app.')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to set up 2FA.')
    } finally {
      setLoading(false)
    }
  }

  const handleVerify = async (e) => {
    e.preventDefault()
    if (!code || code.length < 6) {
      toast.error('Please enter a valid 6-digit code.')
      return
    }
    setLoading(true)
    try {
      const data = await enableTwoFactor(code)
      setBackupCodes(data.backup_codes || [])
      setStep('backup')
      toast.success('Two-factor authentication enabled!')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Invalid code. Try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleDisable = async () => {
    if (!disablePwd) return toast.error('Please enter your password to disable 2FA.')
    setDisabling(true)
    try {
      await disableTwoFactor(disablePwd)
      setDisablePwd('')
      setStatus({ is_enabled: false })
      setStep('intro')
      toast.success('Two-factor authentication disabled.')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to disable 2FA.')
    } finally {
      setDisabling(false)
    }
  }

  return (
    <div style={{ minHeight:'100vh', background:'transparent', display:'flex', alignItems:'center', justifyContent:'center', padding:'24px', paddingTop:'86px', fontFamily:'Inter,system-ui,sans-serif', position:'relative' }}>
      <Background3D speedMultiplier={2} enableScroll={false} />
      <FloatingNav />
      <div style={{ maxWidth:480, width:'100%', background:'rgba(9, 13, 24, 0.75)', backdropFilter:'blur(24px)', WebkitBackdropFilter:'blur(24px)', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:18, padding:'38px 30px', boxSizing:'border-box', boxShadow:'0 20px 50px rgba(0, 0, 0, 0.5), 0 0 35px rgba(29, 158, 117, 0.12)', position:'relative', zIndex:1 }}>

        {/* ---------- Intro ---------- */}
        {step === 'intro' && (
          <>
            <div style={{ textAlign:'center', marginBottom:28 }}>
              <div style={{ width:40, height:40, borderRadius:10, background:'#1D9E75', display:'inline-flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:700, color:'#fff', fontFamily:'Space Grotesk,sans-serif', marginBottom:14 }}>S</div>
              <h1 style={{ fontFamily:'Space Grotesk,sans-serif', fontSize:24, fontWeight:700, color:'#fff', margin:'0 0 6px' }}>Two-Factor Authentication</h1>
              <p style={{ fontSize:13, color:'rgba(255,255,255,0.45)', margin:0 }}>Add an extra layer of security to your account</p>
            </div>

            <div style={{ background:'rgba(255,255,255,0.02)', border:'0.5px solid rgba(255,255,255,0.08)', borderRadius:12, padding:'18px 20px', marginBottom:24 }}>
              <p style={{ margin:'0 0 10px', fontSize:13, color:'rgba(255,255,255,0.7)', fontFamily:'Space Grotesk,sans-serif' }}>How it works:</p>
              <ul style={{ margin:0, paddingLeft:18, fontSize:12, color:'rgba(255,255,255,0.5)', lineHeight:1.8 }}>
                <li>We generate a secret key for your account.</li>
                <li>Scan the QR code with an authenticator app (Google Authenticator, Authy, etc.).</li>
                <li>Enter the 6-digit code to confirm it works.</li>
                <li>Save your backup codes — they let you in if you lose your device.</li>
              </ul>
            </div>

            <button
              onClick={handleSetup}
              disabled={loading}
              style={{ width:'100%', padding:'13px', background:'#1D9E75', color:'#fff', border:'none', borderRadius:10, fontSize:14, fontWeight:600, fontFamily:'Space Grotesk,sans-serif', cursor:loading?'not-allowed':'pointer', opacity:loading?0.7:1, transition:'all 0.2s', boxShadow: '0 4px 14px rgba(29,158,117,0.3)' }}
            >
              {loading ? 'Setting up...' : 'Enable Two-Factor Authentication'}
            </button>
            <p style={{ marginTop:14, textAlign:'center', fontSize:12, color:'rgba(255,255,255,0.4)' }}>
              Already set up? <Link to="/profile" style={{ color:'#1D9E75', fontWeight:600 }}>Go to Profile</Link>
            </p>
          </>
        )}

        {/* ---------- Scan QR ---------- */}
        {step === 'scan' && (
          <>
            <div style={{ textAlign:'center', marginBottom:24 }}>
              <h2 style={{ fontFamily:'Space Grotesk,sans-serif', fontSize:20, fontWeight:700, color:'#fff', margin:'0 0 8px' }}>Scan the QR code</h2>
              <p style={{ fontSize:13, color:'rgba(255,255,255,0.45)', margin:0 }}>Open your authenticator app and scan:</p>
            </div>

            {/* QR code rendered client-side (no external API dependency) */}
            <div style={{ margin:'0 auto 24px', maxWidth:260, display:'flex', justifyContent:'center' }}>
              {qrCodeSvg ? (
                <div
                  dangerouslySetInnerHTML={{ __html: qrCodeSvg }}
                  style={{ width:260, height:260, borderRadius:10, border:'0.5px solid rgba(255,255,255,0.12)', background:'#fff', padding:4 }}
                />
              ) : (
                <div style={{ width:260, height:260, borderRadius:10, border:'0.5px dashed rgba(255,255,255,0.12)', background:'rgba(255,255,255,0.02)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12, color:'rgba(255,255,255,0.4)' }}>
                  Generating QR code…
                </div>
              )}
            </div>

            <div style={{ background:'rgba(255,255,255,0.03)', border:'0.5px solid rgba(255,255,255,0.08)', borderRadius:12, padding:'14px 16px', marginBottom:22, fontFamily:'Inter,sans-serif' }}>
              <div style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.6)', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:8 }}>Setup key (enter manually if you cannot scan)</div>
              <div style={{ display:'flex', gap:6, fontSize:12, fontFamily:'Courier New,monospace', color:'#1D9E75', wordBreak:'break-all' }}>
                {secret.match(/.{1,4}/g)?.join(' ') || secret}
              </div>
              <p style={{ margin:'8px 0 0', fontSize:11, color:'rgba(255,255,255,0.4)' }}>Copy this key into your authenticator app if scanning doesn't work.</p>
            </div>

            <button
              onClick={() => setStep('verify')}
              style={{ width:'100%', padding:'11px', background:'rgba(255,255,255,0.08)', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:10, color:'#fff', fontSize:13, fontWeight:600, fontFamily:'Space Grotesk,sans-serif', cursor:'pointer', transition:'all 0.2s' }}
            >
              I've scanned the code — continue
            </button>
            <p style={{ marginTop:14, textAlign:'center', fontSize:12, color:'rgba(255,255,255,0.4)' }}>
              <Link to="/profile" style={{ color:'#1D9E75', fontWeight:600 }}>Cancel</Link>
            </p>
          </>
        )}

        {/* ---------- Verify ---------- */}
        {step === 'verify' && (
          <>
            <div style={{ textAlign:'center', marginBottom:24 }}>
              <h2 style={{ fontFamily:'Space Grotesk,sans-serif', fontSize:20, fontWeight:700, color:'#fff', margin:'0 0 8px' }}>Verify your setup</h2>
              <p style={{ fontSize:13, color:'rgba(255,255,255,0.45)', margin:0 }}>Enter the 6-digit code from your authenticator app</p>
            </div>

            <form onSubmit={handleVerify}>
              <div style={{ marginBottom:20 }}>
                <input
                  autoFocus
                  type="text"
                  maxLength="8"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\s/g, ''))}
                  style={{ width:'100%', padding:'12px 14px', background:'rgba(255,255,255,0.04)', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:10, fontSize:16, letterSpacing:'2px', color:'#fff', outline:'none', transition:'border-color 0.2s', fontFamily:'Inter,sans-serif', boxSizing:'border-box' }}
                  placeholder="123456"
                />
              </div>
              <button
                type="submit"
                disabled={loading || code.length < 6}
                style={{ width:'100%', padding:'13px', background:'#1D9E75', color:'#fff', border:'none', borderRadius:10, fontSize:14, fontWeight:600, fontFamily:'Space Grotesk,sans-serif', cursor:loading?'not-allowed':'pointer', opacity:loading?0.7:1, transition:'all 0.2s', boxShadow: '0 4px 14px rgba(29,158,117,0.3)' }}
              >
                {loading ? 'Verifying...' : 'Verify & Enable'}
              </button>
            </form>

            <p style={{ marginTop:16, textAlign:'center', fontSize:12, color:'rgba(255,255,255,0.4)' }}>
              <button
                type="button"
                onClick={() => setStep('intro')}
                style={{ background:'transparent', border:'none', color:'rgba(255,255,255,0.5)', cursor:'pointer', fontSize:12, padding:0 }}
              >
                ← Back
              </button>
            </p>
          </>
        )}

        {/* ---------- Backup codes ---------- */}
        {step === 'backup' && (
          <>
            <div style={{ textAlign:'center', marginBottom:24 }}>
              <h2 style={{ fontFamily:'Space Grotesk,sans-serif', fontSize:20, fontWeight:700, color:'#fff', margin:'0 0 8px' }}>Save your backup codes</h2>
              <p style={{ fontSize:13, color:'rgba(255,255,255,0.45)', margin:0 }}>Store these somewhere safe. Each code can be used once.</p>
            </div>

            <div style={{ background:'rgba(255,255,255,0.03)', border:'0.5px solid rgba(255,255,255,0.08)', borderRadius:12, padding:'16px', marginBottom:22, display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:8 }}>
              {backupCodes.map((c, i) => (
                <div key={i} style={{ background:'rgba(29,158,117,0.1)', border:'0.5px solid rgba(29,158,117,0.25)', borderRadius:8, padding:'10px 6px', textAlign:'center', fontSize:13, fontWeight:700, fontFamily:'Space Grotesk,sans-serif', color:'#1D9E75' }}>{c}</div>
              ))}
            </div>

            <p style={{ margin:'0 0 16px', fontSize:12, color:'rgba(255,255,255,0.4)', textAlign:'center' }}>These codes are shown only once. If you lose them, you may lose access to your account.</p>

            <button
              onClick={() => { setStep('manage'); fetchStatus() }}
              style={{ width:'100%', padding:'13px', background:'#1D9E75', color:'#fff', border:'none', borderRadius:10, fontSize:14, fontWeight:600, fontFamily:'Space Grotesk,sans-serif', transition:'all 0.2s', boxShadow: '0 4px 14px rgba(29,158,117,0.3)' }}
            >
              I've saved my codes — Finish
            </button>
          </>
        )}

        {/* ---------- Manage (2FA enabled) ---------- */}
        {step === 'manage' && status.is_enabled && (
          <>
            <div style={{ textAlign:'center', marginBottom:28 }}>
              <div style={{ width:40, height:40, borderRadius:10, background:'#1D9E75', display:'inline-flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:700, color:'#fff', fontFamily:'Space Grotesk,sans-serif', marginBottom:14 }}>S</div>
              <h1 style={{ fontFamily:'Space Grotesk,sans-serif', fontSize:24, fontWeight:700, color:'#fff', margin:'0 0 6px' }}>Two-Factor Authentication</h1>
              <p style={{ fontSize:13, color:'rgba(255,255,255,0.45)', margin:0 }}>2FA is active on your account</p>
            </div>

            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:6, fontSize:12, color:'#1D9E75', fontWeight:600 }}>
              <span style={{ width:10, height:10, borderRadius:'50%', background:'#1D9E75', display:'inline-block' }} />
              <span>Enabled — login requires a 6-digit code</span>
            </div>

            <div style={{ marginTop:18, display:'flex', gap:10, flexDirection:'column' }}>
              <div style={{ display:'flex', gap:10, alignItems:'center' }}>
                <input
                  type="password"
                  value={disablePwd}
                  onChange={e => setDisablePwd(e.target.value)}
                  placeholder="Account password"
                  style={{ flex:1, padding:'10px 14px', background:'rgba(255,255,255,0.04)', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:10, color:'#fff', outline:'none', fontSize:13, fontFamily:'Inter,sans-serif' }}
                />
                <button
                  onClick={handleDisable}
                  disabled={disabling || !disablePwd}
                  style={{ padding:'10px 16px', background:'rgba(248,113,113,0.1)', border:'0.5px solid rgba(248,113,113,0.25)', borderRadius:10, color:'#f87171', fontSize:13, fontWeight:600, fontFamily:'Space Grotesk,sans-serif', cursor: disabling || !disablePwd ? 'not-allowed' : 'pointer', transition:'all 0.2s' }}
                >
                  {disabling ? 'Disabling...' : 'Disable 2FA'}
                </button>
              </div>
              <button
                onClick={() => navigate('/profile')}
                style={{ padding:'11px', background:'transparent', border:'0.5px solid rgba(255,255,255,0.12)', borderRadius:10, color:'rgba(255,255,255,0.7)', fontSize:13, fontWeight:600, fontFamily:'Space Grotesk,sans-serif', cursor:'pointer', transition:'all 0.2s', marginTop:10 }}
              >
                Back to Profile
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
