export interface SongIdentificationMatch {
  providerId: string
  title: string
  artist: string
  confidence: number
}

export interface SongIdentificationProvider {
  readonly name: string
  identify(samples: Float32Array, sampleRate: number): Promise<SongIdentificationMatch | null>
}

// Identificação comercial é opcional e permanece separada da decifração harmônica local.
export class DisabledSongIdentificationProvider implements SongIdentificationProvider {
  readonly name = 'disabled'
  async identify(): Promise<null> { return null }
}
