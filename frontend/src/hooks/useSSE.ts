import { useEffect, useRef } from 'react'

export function useSSE(onMessage: (event: MessageEvent) => void) {
  const esRef = useRef<EventSource | null>(null)

  useEffect(() => {
    const es = new EventSource('/api/v1/events')
    esRef.current = es
    es.onmessage = onMessage
    es.onerror = () => {
      es.close()
      setTimeout(() => {
        const newEs = new EventSource('/api/v1/events')
        esRef.current = newEs
        newEs.onmessage = onMessage
      }, 3000)
    }
    return () => { es.close() }
  }, [])
}
