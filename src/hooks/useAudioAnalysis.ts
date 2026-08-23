import { useEffect, useState } from 'react'
import { AudioAnalysisEngine } from '../audio/audioEngine'
import type { AnalysisSnapshot } from '../types/audio'

const engine = new AudioAnalysisEngine()
const startEngine = async () => {
  await engine.start()
  return engine.getSnapshot().status === 'listening'
}
const stopEngine = () => engine.stop()
const resetEngine = () => engine.resetAnalysis()

export function useAudioAnalysis() {
  const [snapshot, setSnapshot] = useState<AnalysisSnapshot>(() => engine.getSnapshot())

  useEffect(() => engine.subscribe(setSnapshot), [])

  return {
    ...snapshot,
    detectorName: engine.getDetectorName(),
    start: startEngine,
    stop: stopEngine,
    reset: resetEngine,
  }
}
