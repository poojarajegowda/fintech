import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Login from './pages/Login'
import Signup from './pages/Signup'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import OrganizationManagement from './pages/OrganizationManagement'
import AcceptInvitation from './pages/AcceptInvitation'
import ClientManagement from './pages/ClientManagement.jsx'
import ClientList from './pages/ClientList.jsx'
import ClientForm from './pages/ClientForm.jsx'
import ClientDetails from './pages/ClientDetails.jsx'
import CaseManagement from './pages/CaseManagement.jsx'
import CaseList from './pages/CaseList.jsx'
import CaseForm from './pages/CaseForm.jsx'
import CaseDetails from './pages/CaseDetails.jsx'
import CaseStageSettings from './pages/CaseStageSettings.jsx'
import HearingsDashboard from './pages/HearingsDashboard.jsx'
import HearingForm from './pages/HearingForm.jsx'
import HearingDetails from './pages/HearingDetails.jsx'
import TaskDashboard from './pages/TaskDashboard.jsx'
import TaskForm from './pages/TaskForm.jsx'
import TaskDetails from './pages/TaskDetails.jsx'
import DocumentsDashboard from './pages/DocumentsDashboard.jsx'


function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/signup" />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/home" element={<Home />} />
        <Route path="/organizations" element={<OrganizationManagement />} />
        <Route path="/clients" element={<ClientManagement />}>
          <Route index element={<ClientList />} />
          <Route path="new" element={<ClientForm />} />
          <Route path=":clientId" element={<ClientDetails />} />
          <Route path=":clientId/edit" element={<ClientForm />} />
        </Route>
        <Route path="/cases" element={<CaseManagement />}>
          <Route index element={<CaseList />} />
          <Route path="new" element={<CaseForm />} />
          <Route path="my" element={<CaseList mine />} />
          <Route path="stages" element={<CaseStageSettings />} />
          <Route path="hearings" element={<HearingsDashboard />} />
          <Route path="hearings/new" element={<HearingForm />} />
          <Route path="hearings/:hearingId" element={<HearingDetails />} />
          <Route path=":caseId" element={<CaseDetails />} />
          <Route path=":caseId/edit" element={<CaseForm />} />
        </Route>
        <Route path="/tasks" element={<CaseManagement />}>
          <Route index element={<TaskDashboard />} />
          <Route path="board" element={<TaskDashboard board />} />
          <Route path="my" element={<TaskDashboard mine />} />
          <Route path="new" element={<TaskForm />} />
          <Route path=":taskId/edit" element={<TaskForm />} />
          <Route path=":taskId" element={<TaskDetails />} />
        </Route>
        <Route path="/documents" element={<CaseManagement />}>
          <Route index element={<DocumentsDashboard />} />
          <Route path="upload" element={<DocumentsDashboard />} />
        </Route>
        <Route path="/accept-invitation" element={<AcceptInvitation />} />
        <Route path="/reset-password" element={<ResetPassword />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
