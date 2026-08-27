export function hannWindow(size: number): Float32Array {
  const result = new Float32Array(size)
  for (let index = 0; index < size; index += 1) {
    result[index] = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / Math.max(1, size - 1))
  }
  return result
}

function reverseBits(value: number, bits: number): number {
  let reversed = 0
  for (let index = 0; index < bits; index += 1) {
    reversed = (reversed << 1) | (value & 1)
    value >>= 1
  }
  return reversed
}

export function fftMagnitude(input: Float32Array, window: Float32Array): Float32Array {
  const size = window.length
  if ((size & (size - 1)) !== 0) throw new Error('FFT exige tamanho potência de dois.')
  const real = new Float64Array(size)
  const imaginary = new Float64Array(size)
  const bits = Math.log2(size)
  for (let index = 0; index < size; index += 1) {
    real[reverseBits(index, bits)] = (input[index] ?? 0) * (window[index] ?? 0)
  }

  for (let length = 2; length <= size; length *= 2) {
    const angle = (-2 * Math.PI) / length
    const half = length / 2
    for (let start = 0; start < size; start += length) {
      for (let offset = 0; offset < half; offset += 1) {
        const cos = Math.cos(angle * offset)
        const sin = Math.sin(angle * offset)
        const even = start + offset
        const odd = even + half
        const oddReal = real[odd] ?? 0
        const oddImaginary = imaginary[odd] ?? 0
        const rotatedReal = oddReal * cos - oddImaginary * sin
        const rotatedImaginary = oddReal * sin + oddImaginary * cos
        const evenReal = real[even] ?? 0
        const evenImaginary = imaginary[even] ?? 0
        real[even] = evenReal + rotatedReal
        imaginary[even] = evenImaginary + rotatedImaginary
        real[odd] = evenReal - rotatedReal
        imaginary[odd] = evenImaginary - rotatedImaginary
      }
    }
  }

  const magnitude = new Float32Array(size / 2)
  for (let index = 0; index < magnitude.length; index += 1) {
    magnitude[index] = Math.hypot(real[index] ?? 0, imaginary[index] ?? 0)
  }
  return magnitude
}
