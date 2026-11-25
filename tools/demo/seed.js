// DEMO MODE ONLY. Puts the demo reports on the fake server before the app
// starts; the app's real sync engine then pulls them into a fresh Dexie
// database, exactly as it would from Supabase.
import Dexie from 'dexie'
import { fakeServer } from '../../src/test/fakeSyncServer.js'
import { DEMO_PEOPLE, DEMO_REPORTS } from './demoReports.js'

const PHOTO_COLOURS = {
  before: ['#6b7280', '#374151'],
  after: ['#9ca3af', '#4b5563'],
}

// A photo file from tools/demo/photos/; a plain drawn picture if it is missing.
async function loadPhoto(file, kind) {
  try {
    const response = await fetch(`/tools/demo/photos/${file}`)
    if (response.ok && response.headers.get('content-type')?.startsWith('image/')) {
      return await response.blob()
    }
  } catch {
    // fall through to the drawn picture
  }
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 900
  const context = canvas.getContext('2d')
  const [top, bottom] = PHOTO_COLOURS[kind]
  context.fillStyle = top
  context.fillRect(0, 0, 1200, 450)
  context.fillStyle = bottom
  context.fillRect(0, 450, 1200, 450)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8))
}

function iso(time) {
  return new Date(time).toISOString()
}

export async function seedDemo() {
  // A clean device for every page load, so screenshots are repeatable.
  await Dexie.delete('campus-fixit')
  fakeServer.reset()

  Object.values(DEMO_PEOPLE).forEach((person) => fakeServer.addProfile(person))

  const now = Date.now()
  let eventId = 1000

  for (const demo of DEMO_REPORTS) {
    const createdAt = now - demo.ago
    const reporterId = DEMO_PEOPLE[demo.reporter].id
    const last = demo.history.at(-1)
    const status = last ? last[0] : 'new'
    const updatedAt = last ? createdAt + last[1] : createdAt
    const resolved = status === 'resolved'

    const report = fakeServer.addReport({
      reporter_id: reporterId,
      category: demo.category,
      title: demo.title,
      description: demo.description,
      lat: demo.lat,
      lng: demo.lng,
      accuracy: demo.accuracy,
      location_source: 'gps',
      heading: demo.heading,
      heading_absolute: true,
      needs_calibration: false,
      tilt: demo.tilt,
      status,
      assigned_to: status === 'new' ? null : DEMO_PEOPLE.estates.id,
      created_at: iso(createdAt),
      updated_at: iso(updatedAt),
      resolved_at: resolved ? iso(updatedAt) : null,
      resolved_by: resolved ? DEMO_PEOPLE.estates.id : null,
    })

    // The history the server's trigger would have written.
    const events = [[null, 'new', 0, reporterId, null]]
    let from = 'new'
    for (const [to, after, note = null] of demo.history) {
      events.push([from, to, after, DEMO_PEOPLE.estates.id, note])
      from = to
    }
    for (const [fromStatus, toStatus, after, changedBy, note] of events) {
      fakeServer.events.push({
        id: eventId++,
        report_id: report.id,
        from_status: fromStatus,
        to_status: toStatus,
        changed_by: changedBy,
        note,
        created_at: iso(createdAt + after),
      })
    }

    for (const photo of demo.photos) {
      const blob = await loadPhoto(photo.file, photo.kind)
      const isAfter = photo.kind === 'after'
      fakeServer.addPhoto(report.id, blob, {
        kind: photo.kind,
        source: 'camera',
        lat: demo.lat,
        lng: demo.lng,
        accuracy: demo.accuracy,
        location_source: 'gps',
        heading: isAfter ? null : demo.heading,
        heading_absolute: !isAfter,
        tilt: isAfter ? null : demo.tilt,
        taken_at: iso(isAfter ? updatedAt : createdAt),
        uploaded_by: isAfter ? DEMO_PEOPLE.estates.id : reporterId,
      })
    }
  }

  // The server sees the demo user's requests as theirs (auth.uid()).
  const role = sessionStorage.getItem('demo-role') === 'estates' ? 'estates' : 'reporter'
  fakeServer.actAs(DEMO_PEOPLE[role].id)
}
