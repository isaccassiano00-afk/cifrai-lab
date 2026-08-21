const PROCESSOR_NAME = 'pitch-frame-processor'

class PitchFrameProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super()
    const processorOptions = options.processorOptions || {}
    this.frameSize = processorOptions.frameSize || 4096
    this.hopSize = processorOptions.hopSize || 2048
    this.ring = new Float32Array(this.frameSize)
    this.writeIndex = 0
    this.samplesStored = 0
    this.samplesSinceFrame = 0
    this.framesSent = 0

    this.port.postMessage({
      type: 'ready',
      processorName: PROCESSOR_NAME,
      frameSize: this.frameSize,
      hopSize: this.hopSize,
    })
  }

  process(inputs) {
    try {
      const channel = inputs[0] && inputs[0][0]
      if (!channel) return true

      for (let index = 0; index < channel.length; index += 1) {
        this.ring[this.writeIndex] = channel[index]
        this.writeIndex = (this.writeIndex + 1) % this.frameSize
        this.samplesStored = Math.min(this.frameSize, this.samplesStored + 1)
        this.samplesSinceFrame += 1
      }

      if (this.samplesStored === this.frameSize && this.samplesSinceFrame >= this.hopSize) {
        this.samplesSinceFrame = 0
        const frame = new Float32Array(this.frameSize)
        const tailLength = this.frameSize - this.writeIndex
        frame.set(this.ring.subarray(this.writeIndex), 0)
        frame.set(this.ring.subarray(0, this.writeIndex), tailLength)
        this.framesSent += 1
        this.port.postMessage({
          type: 'frame',
          frame,
          frameNumber: this.framesSent,
          quantumSize: channel.length,
        }, [frame.buffer])
      }
      return true
    } catch (error) {
      this.port.postMessage({
        type: 'processor-error',
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      })
      return false
    }
  }
}

registerProcessor(PROCESSOR_NAME, PitchFrameProcessor)
