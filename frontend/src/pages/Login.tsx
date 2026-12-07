import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Zap } from 'lucide-react'
import { authApi } from '../api/auth'
import { useAppStore } from '../store'

export function Login() {
  const navigate = useNavigate()
  const setAuth = useAppStore(s => s.setAuth)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await authApi.login({ username, password })
      setAuth(data.access_token, {
        id: data.user_id,
        username: data.username,
        role: data.role,
        full_name: data.full_name,
      })
      navigate('/', { replace: true })
    } catch (err) {
      setError((err as Error).message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f6f8fa] flex items-center justify-center">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex justify-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#1f883d] flex items-center justify-center">
            <Zap className="w-6 h-6 text-white" />
          </div>
        </div>

        <div className="bg-white border border-[#d1d9e0] rounded-lg p-8 shadow-sm">
          <h1 className="text-lg font-semibold text-[#1f2328] mb-1 text-center">Sign in</h1>
          <p className="text-sm text-[#59636e] text-center mb-6">Job Orchestrator</p>

          {error && (
            <div className="mb-4 px-3 py-2 bg-[#ffebe9] border border-[#cf222e]/30 rounded-md text-sm text-[#cf222e]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#1f2328] mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                required
                autoFocus
                className="w-full px-3 py-2 border border-[#d1d9e0] rounded-md text-sm focus:outline-none focus:border-[#0969da] focus:ring-1 focus:ring-[#0969da]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#1f2328] mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                className="w-full px-3 py-2 border border-[#d1d9e0] rounded-md text-sm focus:outline-none focus:border-[#0969da] focus:ring-1 focus:ring-[#0969da]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 bg-[#1f883d] hover:bg-[#1a7f37] text-white text-sm font-medium rounded-md transition-colors disabled:opacity-50"
            >
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
