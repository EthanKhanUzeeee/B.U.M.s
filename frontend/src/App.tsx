import { Route, Routes } from 'react-router'
import { AppLayout } from './components/AppLayout'
import { AccountDetailScreen } from './screens/AccountDetailScreen'
import { AccountsScreen } from './screens/AccountsScreen'
import { ActivityScreen } from './screens/ActivityScreen'
import { CheckInScreen } from './screens/CheckInScreen'
import { HomeScreen } from './screens/HomeScreen'
import { InsightsScreen } from './screens/InsightsScreen'
import { JarsScreen } from './screens/JarsScreen'
import { RequireLogin } from './screens/LoginScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { RequireSetup, SetupScreen } from './screens/SetupScreen'

export default function App() {
  return (
    <Routes>
      <Route element={<RequireLogin />}>
        <Route element={<AppLayout />}>
          <Route path="/setup" element={<SetupScreen />} />
          <Route element={<RequireSetup />}>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/activity" element={<ActivityScreen />} />
            <Route path="/jars" element={<JarsScreen />} />
            <Route path="/insights" element={<InsightsScreen />} />
            <Route path="/accounts" element={<AccountsScreen />} />
            <Route path="/accounts/:id" element={<AccountDetailScreen />} />
            <Route path="/checkin" element={<CheckInScreen />} />
            <Route path="/settings" element={<SettingsScreen />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}
