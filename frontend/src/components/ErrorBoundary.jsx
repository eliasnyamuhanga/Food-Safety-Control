import { Component } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Home, RefreshCw } from 'lucide-react'
import Logo from './Logo'

/**
 * Last-resort UI guard. Prevents a rendering error from leaving users with a
 * blank page and gives them a safe way back into the app.
 */
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    // Keep the technical detail in the console for support; the UI stays simple.
    console.error('Unhandled UI error', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="grid min-h-screen place-items-center bg-[#F4F7FA] px-5">
        <div className="w-full max-w-md text-center">
          <div className="mb-8 flex justify-center">
            <Logo />
          </div>
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-amber-50 text-amber-600 shadow-card ring-1 ring-amber-200">
            <AlertTriangle className="h-7 w-7" />
          </span>
          <h1 className="mt-6 font-display text-xl font-semibold text-navy-950">
            Something went wrong
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-navy-500">
            The screen could not be displayed. Your saved data is not affected. Reload the page or
            return to the dashboard.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-navy-400">
            Hitilafu imetokea. Data yako iliyohifadhiwa haijaathirika. Pakia upya ukurasa au rudi
            kwenye dashibodi.
          </p>
          <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-secondary"
            >
              <RefreshCw className="h-4 w-4" />
              Reload / Pakia upya
            </button>
            <Link to="/dashboard" className="btn-primary" onClick={() => this.setState({ error: null })}>
              <Home className="h-4 w-4" />
              Dashboard
            </Link>
          </div>
          {import.meta.env.DEV && (
            <pre className="mt-6 max-h-40 overflow-auto rounded-xl bg-white p-3 text-left text-[10px] leading-relaxed text-red-700 ring-1 ring-navy-100">
              {String(this.state.error?.stack || this.state.error)}
            </pre>
          )}
        </div>
      </div>
    )
  }
}
