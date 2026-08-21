import pitchWorkletModuleAsset from './worklets/pitchFrameProcessor.worklet.js?url&no-inline'

export const PITCH_WORKLET_PROCESSOR_NAME = 'pitch-frame-processor'

export type WorkletStartupStage = 'http-preflight' | 'add-module' | 'create-node' | 'processor-ready' | 'first-frame'

export interface WorkletModuleInspection {
  requestedUrl: string
  finalUrl: string
  httpStatus: number
  ok: boolean
  contentType: string | null
  contentLength: number
  looksLikeHtml: boolean
}

export interface WorkletFailureDiagnostic {
  stage: WorkletStartupStage
  requestedUrl: string
  finalUrl: string | null
  httpStatus: number | null
  contentType: string | null
  message: string
  stack: string | null
  errorName: string
  audioContextState: AudioContextState
  processorName: string
}

export class WorkletStartupError extends Error {
  readonly stage: WorkletStartupStage
  readonly inspection: WorkletModuleInspection | null

  constructor(stage: WorkletStartupStage, message: string, inspection: WorkletModuleInspection | null, cause?: unknown) {
    super(message, { cause })
    this.name = 'WorkletStartupError'
    this.stage = stage
    this.inspection = inspection
  }
}

export function resolvePitchWorkletModuleUrl(baseUrl: string): string {
  return new URL(pitchWorkletModuleAsset, baseUrl).href
}

export async function inspectWorkletModule(moduleUrl: string): Promise<WorkletModuleInspection> {
  let response: Response
  try {
    response = await fetch(moduleUrl, {
      cache: 'no-store',
      credentials: 'same-origin',
    })
  } catch (error) {
    throw new WorkletStartupError(
      'http-preflight',
      `A requisição de diagnóstico do AudioWorklet falhou: ${error instanceof Error ? error.message : String(error)}`,
      null,
      error,
    )
  }

  const source = await response.clone().text()
  const inspection: WorkletModuleInspection = {
    requestedUrl: moduleUrl,
    finalUrl: response.url,
    httpStatus: response.status,
    ok: response.ok,
    contentType: response.headers.get('content-type'),
    contentLength: source.length,
    looksLikeHtml: /^\s*(?:<!doctype\s+html|<html)/i.test(source),
  }

  const isJavaScript = /(?:java|ecma)script/i.test(inspection.contentType ?? '')
  if (!inspection.ok || !isJavaScript || inspection.looksLikeHtml) {
    throw new WorkletStartupError(
      'http-preflight',
      `Resposta inválida para o AudioWorklet: HTTP ${inspection.httpStatus}, Content-Type ${inspection.contentType ?? 'ausente'}.`,
      inspection,
    )
  }

  return inspection
}

export function reportWorkletFailure(
  error: unknown,
  stage: WorkletStartupStage,
  moduleUrl: string,
  context: AudioContext,
  inspection: WorkletModuleInspection | null,
): WorkletFailureDiagnostic {
  const resolvedInspection = error instanceof WorkletStartupError ? error.inspection ?? inspection : inspection
  const resolvedStage = error instanceof WorkletStartupError ? error.stage : stage
  const errorObject = error instanceof Error ? error : new Error(String(error))
  const diagnostic: WorkletFailureDiagnostic = {
    stage: resolvedStage,
    requestedUrl: moduleUrl,
    finalUrl: resolvedInspection?.finalUrl ?? null,
    httpStatus: resolvedInspection?.httpStatus ?? null,
    contentType: resolvedInspection?.contentType ?? null,
    message: errorObject.message,
    stack: errorObject.stack ?? null,
    errorName: errorObject.name,
    audioContextState: context.state,
    processorName: PITCH_WORKLET_PROCESSOR_NAME,
  }
  console.error('[AudioWorklet] Falha na inicialização', diagnostic)
  return diagnostic
}

export async function loadPitchWorkletModule(context: AudioContext, baseUrl: string) {
  const moduleUrl = resolvePitchWorkletModuleUrl(baseUrl)
  let inspection: WorkletModuleInspection | null = null
  try {
    inspection = await inspectWorkletModule(moduleUrl)
    await context.audioWorklet.addModule(moduleUrl)
    console.info('[AudioWorklet] Módulo carregado', {
      requestedUrl: moduleUrl,
      finalUrl: inspection.finalUrl,
      httpStatus: inspection.httpStatus,
      contentType: inspection.contentType,
      audioContextState: context.state,
      processorName: PITCH_WORKLET_PROCESSOR_NAME,
    })
    return { moduleUrl, inspection }
  } catch (error) {
    reportWorkletFailure(error, 'add-module', moduleUrl, context, inspection)
    if (error instanceof WorkletStartupError) throw error
    throw new WorkletStartupError(
      'add-module',
      `audioWorklet.addModule() falhou para ${moduleUrl}: ${error instanceof Error ? error.message : String(error)}`,
      inspection,
      error,
    )
  }
}
