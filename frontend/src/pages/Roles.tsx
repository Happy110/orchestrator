import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Shield, Lock } from 'lucide-react'
import { rolesApi, type Role } from '../api/roles'
import { useHasPermission } from '../hooks/usePermissions'

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      <td className="px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#f0f3f6] shrink-0" />
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-24 bg-[#f0f3f6] rounded" />
              <div className="h-4 w-12 bg-[#f0f3f6] rounded-full" />
            </div>
            <div className="h-2.5 w-40 bg-[#f0f3f6] rounded" />
          </div>
        </div>
      </td>
      <td className="px-5 py-4"><div className="h-6 w-20 bg-[#f0f3f6] rounded-full" /></td>
      <td className="px-5 py-4" />
    </tr>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function Roles() {
  const navigate             = useNavigate()
  const canManageSystemRoles = useHasPermission('system_roles', 'edit')

  const [roles, setRoles]     = useState<Role[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    rolesApi.list().then(r => setRoles(r.items)).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const canEdit = (role: Role) => !role.is_system || canManageSystemRoles

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-base font-semibold text-[#1f2328]">Roles & Permissions</h2>
          <p className="text-sm text-[#57606a] mt-0.5">
            Define who can read, edit, and delete each resource
          </p>
        </div>
        <button
          onClick={() => navigate('/roles/new')}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1f883d] hover:bg-[#1a7f37] text-white text-sm font-medium rounded-md transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          New Role
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#d1d9e0] rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#eaeef2] bg-[#f6f8fa]">
              <th className="text-left px-5 py-3 text-xs font-semibold text-[#57606a]">Role</th>
              <th className="text-left px-5 py-3 text-xs font-semibold text-[#57606a] w-28">Type</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f6f8fa]">
            {loading ? (
              [1, 2, 3].map(i => <SkeletonRow key={i} />)
            ) : roles.length === 0 ? (
              <tr>
                <td colSpan={2} className="px-5 py-16 text-center">
                  <div className="w-10 h-10 rounded-xl bg-[#f6f8fa] flex items-center justify-center mx-auto mb-3">
                    <Shield className="w-5 h-5 text-[#b0b8c1]" />
                  </div>
                  <p className="text-sm font-semibold text-[#1f2328] mb-1">No roles yet</p>
                  <p className="text-xs text-[#8c959f]">Create a role to assign fine-grained permissions</p>
                </td>
              </tr>
            ) : (
              roles.map(role => {
                const editable = canEdit(role)
                return (
                  <tr
                    key={role.id}
                    onClick={() => editable && navigate(`/roles/${role.id}/edit`)}
                    className={`group hover:bg-[#f6f8fa] transition-colors ${editable ? 'cursor-pointer' : ''}`}
                  >

                    {/* Role name + type tag + description */}
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          role.is_system ? 'bg-[#fff8c5]' : 'bg-[#f0f6ff]'
                        }`}>
                          {role.is_system
                            ? <Lock className="w-3.5 h-3.5 text-[#9a6700]" />
                            : <Shield className="w-3.5 h-3.5 text-[#0969da]" />
                          }
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[#1f2328]">{role.name}</p>
                          {role.description
                            ? <p className="text-xs text-[#8c959f] mt-0.5">{role.description}</p>
                            : <p className="text-xs text-[#c8d1da] mt-0.5 italic">No description</p>
                          }
                        </div>
                      </div>
                    </td>

                    {/* Type */}
                    <td className="px-5 py-3.5">
                      {role.is_system ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#fff8c5] text-[#9a6700] border border-[#e3c74b]/50">
                          <Lock className="w-3 h-3" />
                          System
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#f0f6ff] text-[#0969da] border border-[#c8dfff]">
                          <Shield className="w-3 h-3" />
                          Custom
                        </span>
                      )}
                    </td>

                  </tr>
                )
              })
            )}
          </tbody>
        </table>

      </div>
    </div>
  )
}
