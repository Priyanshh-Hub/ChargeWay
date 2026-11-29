import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx' // Make sure this points to your file
import '@fontsource/outfit/300.css'
import '@fontsource/outfit/400.css'
import '@fontsource/outfit/500.css'
import '@fontsource/outfit/600.css'
import '@fontsource/outfit/700.css'
import '@fontsource/outfit/800.css'
import '@fontsource/poppins/500.css'
import '@fontsource/poppins/600.css'
import '@fontsource-variable/unbounded'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'
import './index.css'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { API_BASE } from './api/api'

// Wake the API (free hosts sleep after ~15 min idle and take 30–60 s to start) while the
// page itself is still loading, so login/stations don't wait for a cold start.
try { fetch(`${API_BASE}/health`, { method: 'GET', mode: 'cors', cache: 'no-store' }).catch(() => {}) } catch { /* ignore */ }

// Set VITE_GOOGLE_CLIENT_ID in Frontend/.env to enable the Google Sign-In
// button (see Backend/.env.example for how to create one). Passing an
// empty client ID is safe — the provider just won't be able to render a
// working button until it's set.
const GOOGLE_CLIENT_ID = import.meta.env?.VITE_GOOGLE_CLIENT_ID || ''

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <App />
    </GoogleOAuthProvider>
  </React.StrictMode>,
)
