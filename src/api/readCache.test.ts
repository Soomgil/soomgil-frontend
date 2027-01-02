import { afterEach, describe, expect, it, vi } from 'vitest'
import { afterWrite, invalidateReads, readOnce, setReadAccount } from './readCache'

describe('page reads', () => {
  afterEach(() => {
    setReadAccount()
    invalidateReads('awards')
    vi.useRealTimers()
  })

  it('joins simultaneous reads, isolates mutable DTOs and expires by time', async () => {
    vi.useFakeTimers()
    setReadAccount('A')
    const load = vi.fn(async () => ({ items: [1] }))
    const read = () => readOnce('stories', {page: 0}, 60, load)
    const [one, two] = await Promise.all([read(), read()])
    one.items.push(3)
    expect(two.items).toEqual([1])
    expect(load).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60_001)
    await read()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('does not reuse changes, errors or another account’s data', async () => {
    const load = vi.fn(async () => true).mockRejectedValueOnce(new Error('network'))
    const read = () => readOnce('taste', 'saved', 60, load)
    setReadAccount('A')
    await expect(read()).rejects.toThrow('network')
    await read()
    afterWrite('/places/KTO/1/save')
    await read()
    setReadAccount('B')
    await read()
    setReadAccount()
    setReadAccount('A')
    await read()
    expect(load).toHaveBeenCalledTimes(5)
  })

  it('retains public photos across logins but separates dates', async () => {
    const load = vi.fn(async () => [])
    await readOnce('awards', 'day1', 86400, load)
    setReadAccount('A')
    await readOnce('awards', 'day1', 86400, load)
    await readOnce('awards', 'day2', 86400, load)
    expect(load).toHaveBeenCalledTimes(2)
  })
})
