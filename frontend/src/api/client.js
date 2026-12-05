import axios from 'axios'
import useAuthStore from '../store/authStore'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL
    ? `${import.meta.env.VITE_API_URL.replace(/\/+$/, '')}/api/v1`
    : '/api/v1',
  timeout: 60000, // 60s — AI call can be slow
  headers: { 'Content-Type': 'application/json' },
})

// Add a request interceptor to attach the JWT token
api.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().token
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only clear stored auth state if a protected request gets a 401, not the login endpoint itself
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      useAuthStore.getState().logout()
    }
    return Promise.reject(error)
  }
)

// Auth

export const login = async (email, password) => {
  const { data } = await api.post('/auth/login', { email: email.trim().toLowerCase(), password })
  return data
}

export const verifyTwoFactor = async (tempToken, code) => {
  const { data } = await api.post('/auth/2fa/verify', { temp_token: tempToken, code })
  return data
}

export const register = async (firstName, middleName, lastName, email, password) => {
  const { data } = await api.post('/auth/register', {
    first_name: firstName.trim(),
    middle_name: middleName.trim() || null,
    last_name: lastName.trim(),
    email: email.trim().toLowerCase(),
    password,
  })
  return data
}

// Two-Factor Authentication (2FA)

export const getTwoFactorStatus = async () => {
  const { data } = await api.get('/auth/2fa/status')
  return data
}

export const setupTwoFactor = async () => {
  const { data } = await api.post('/auth/2fa/setup')
  return data
}

export const enableTwoFactor = async (code) => {
  const { data } = await api.post('/auth/2fa/enable', { code })
  return data
}

export const disableTwoFactor = async (password) => {
  const { data } = await api.post('/auth/2fa/disable', { password })
  return data
}

// Google OAuth

export const loginWithGoogle = async (credential) => {
  const { data } = await api.post('/auth/google/verify', { credential })
  return data
}

export const getGoogleLoginUrl = async () => {
  const { data } = await api.get('/auth/google/login')
  return data.auth_url
}

// Schema

export const uploadSchemaFile = async (file) => {
  const form = new FormData()
  form.append('file', file)
  const { data } = await api.post('/upload-schema', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}

export const uploadSchemaText = async (schemaText) => {
  const form = new FormData()
  form.append('schema_text', schemaText)
  const { data } = await api.post('/upload-schema', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}

// Queries

export const uploadQueries = async (sessionId, queries) => {
  const { data } = await api.post('/upload-queries', {
    session_id: sessionId,
    queries,
  })
  return data
}

// Analysis

export const runAnalysis = async (sessionId) => {
  const { data } = await api.post('/analyze', { session_id: sessionId })
  return data
}

export const getSession = async (sessionId) => {
  const { data } = await api.get(`/session/${sessionId}`)
  return data
}

// Projects / History

export const getProjects = async () => {
  const { data } = await api.get('/projects')
  return data
}

export const deleteProject = async (projectId) => {
  const { data } = await api.delete(`/projects/${projectId}`)
  return data
}

export default api
