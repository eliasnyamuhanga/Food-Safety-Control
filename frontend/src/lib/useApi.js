import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'

/**
 * Small data-loading hook with an explicit reload function.
 * `deps` should contain the values that should trigger a refetch.
 */
export function useApi(path, { enabled = true, deps = [], initial = null } = {}) {
  const [data, setData] = useState(initial)
  const [loading, setLoading] = useState(Boolean(enabled))
  const [error, setError] = useState(null)
  const alive = useRef(true)
  const pathRef = useRef(path)
  pathRef.current = path

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const reload = useCallback(async () => {
    if (!enabled) {
      setLoading(false)
      return null
    }
    setLoading(true)
    setError(null)
    try {
      const result = await api.get(pathRef.current)
      if (alive.current) setData(result)
      return result
    } catch (err) {
      if (alive.current) setError(err)
      return null
    } finally {
      if (alive.current) setLoading(false)
    }
  }, [enabled])

  useEffect(() => {
    if (enabled) reload()
    else {
      setLoading(false)
      setData(initial)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, enabled, ...deps])

  return { data, setData, loading, error, reload }
}

export function usePolling(reload, milliseconds, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') reload()
    }, milliseconds)
    return () => window.clearInterval(timer)
  }, [reload, milliseconds, enabled])
}
