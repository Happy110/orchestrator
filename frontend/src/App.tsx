import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Layout } from './components/Layout/Layout'
import { Login } from './pages/Login'
import { Dashboard } from './pages/Dashboard'
import { Jobs } from './pages/Jobs'
import { JobDetail } from './pages/JobDetail'
import { Workflows } from './pages/Workflows'
import { WorkflowDetail } from './pages/WorkflowDetail'
import { WorkflowEditor } from './pages/WorkflowEditor'
import { Executions } from './pages/Executions'
import { ExecutionDetail } from './pages/ExecutionDetail'
import { Variables } from './pages/Variables'
import { VariableFormPage } from './pages/VariableFormPage'
import { Schedules } from './pages/Schedules'
import { ScheduleFormPage } from './pages/ScheduleFormPage'
import { JobFormPage } from './pages/JobFormPage'
import { Settings } from './pages/Settings'
import { Users } from './pages/Users'
import { UserForm } from './pages/UserForm'
import { Roles } from './pages/Roles'
import { RoleForm } from './pages/RoleForm'


export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public */}
        <Route path="/login" element={<Login />} />

        {/* Full-screen workflow editor — no sidebar/header */}
        <Route path="/workflows/new" element={<WorkflowEditor />} />
        <Route path="/workflows/:id/edit" element={<WorkflowEditor />} />

        {/* Main app with sidebar + header layout */}
        <Route path="/" element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="jobs" element={<Jobs />} />
          <Route path="jobs/new" element={<JobFormPage />} />
          <Route path="jobs/:id/edit" element={<JobFormPage />} />
          <Route path="jobs/:id" element={<JobDetail />} />
          <Route path="workflows" element={<Workflows />} />
          <Route path="workflows/:id" element={<WorkflowDetail />} />
          <Route path="executions" element={<Executions />} />
          <Route path="executions/:id" element={<ExecutionDetail />} />
          <Route path="variables" element={<Variables />} />
          <Route path="variables/new" element={<VariableFormPage />} />
          <Route path="variables/:id/edit" element={<VariableFormPage />} />
          <Route path="schedules" element={<Schedules />} />
          <Route path="schedules/new" element={<ScheduleFormPage />} />
          <Route path="schedules/:id/edit" element={<ScheduleFormPage />} />
          <Route path="users" element={<Users />} />
          <Route path="users/new" element={<UserForm />} />
          <Route path="users/:id/edit" element={<UserForm />} />
          <Route path="roles" element={<Roles />} />
          <Route path="roles/new" element={<RoleForm />} />
          <Route path="roles/:id/edit" element={<RoleForm />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
