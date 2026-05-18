/**
 * App.tsx — Application entry point.
 *
 * Wraps the app in AuthProvider and delegates all routing to AppRouter.
 * Routing logic lives in src/routing/AppRouter.tsx.
 */

import { AuthProvider } from './lib/auth'
import { AppRouter }    from './routing/AppRouter'
import './index.css'

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  )
}
