import { nearest, type Box } from '../src/focus'

const box = (left: number, top: number, w = 100, h = 100): Box => ({ left, top, right: left + w, bottom: top + h })

describe('nearest', () => {
  const from = box(500, 500)
  it('goes straight ahead before going sideways', () => {
    const boxes = [box(620, 620), box(900, 500), box(500, 700)]
    expect(nearest(from, boxes, 'right')).toBe(1)
    expect(nearest(from, boxes, 'down')).toBe(2)
  })
  it('never goes the wrong way', () => {
    expect(nearest(from, [box(100, 500), box(500, 100)], 'right')).toBe(-1)
    expect(nearest(from, [box(100, 500), box(500, 100)], 'down')).toBe(-1)
  })
  it('finds a wide row below from a button at its end', () => {
    expect(nearest(box(1700, 100), [box(400, 300, 1400, 78), box(400, 390, 1400, 78)], 'down')).toBe(0)
  })
  it('allows a little overlap between neighbours', () => {
    expect(nearest(from, [box(590, 500)], 'right')).toBe(0)
  })
})
