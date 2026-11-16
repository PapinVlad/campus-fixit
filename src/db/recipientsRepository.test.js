// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db.js'
import { deleteRecipient, getRecipient, saveRecipient } from './recipientsRepository.js'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('recipients', () => {
  it('saves a recipient for a category', async () => {
    await saveRecipient('lighting', { name: 'Estates', email: 'estates@example.com' })

    expect(await getRecipient('lighting')).toEqual({
      category: 'lighting',
      name: 'Estates',
      email: 'estates@example.com',
      tel: '',
    })
  })

  it('replaces the recipient of the same category instead of adding a second one', async () => {
    await saveRecipient('lighting', { name: 'Estates', email: 'estates@example.com' })
    await saveRecipient('lighting', { name: 'Electrician', tel: '+441410000000' })

    expect(await db.recipients.count()).toBe(1)
    expect(await getRecipient('lighting')).toMatchObject({ name: 'Electrician', email: '' })
  })

  it('keeps categories apart', async () => {
    await saveRecipient('lighting', { name: 'Estates', email: 'estates@example.com' })
    await saveRecipient('litter', { name: 'Cleaning', tel: '+441410000001' })

    expect((await getRecipient('litter')).name).toBe('Cleaning')
    expect((await getRecipient('lighting')).name).toBe('Estates')
  })

  it('deletes a recipient', async () => {
    await saveRecipient('lighting', { name: 'Estates', email: 'estates@example.com' })

    await deleteRecipient('lighting')

    expect(await getRecipient('lighting')).toBeUndefined()
  })
})
