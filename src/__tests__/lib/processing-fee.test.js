import { processingFeeCents } from '@/lib/processing-fee'

describe('processingFeeCents', () => {
  it('charges 2.9% plus 30 cents, rounded to the cent', () => {
    expect(processingFeeCents(20000)).toBe(610)
    expect(processingFeeCents(10000)).toBe(320)
    expect(processingFeeCents(4999)).toBe(175)
  })

  it('never exceeds the charge itself', () => {
    expect(processingFeeCents(100)).toBe(33)
    expect(processingFeeCents(20)).toBe(20)
  })

  it('returns 0 for empty or invalid amounts', () => {
    expect(processingFeeCents(0)).toBe(0)
    expect(processingFeeCents(-500)).toBe(0)
    expect(processingFeeCents(NaN)).toBe(0)
  })
})
