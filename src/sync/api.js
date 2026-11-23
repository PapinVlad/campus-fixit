import { supabase } from '../lib/supabase.js'
import { isAlreadyExists, toSyncError } from './errors.js'
import { BUCKET } from './mappers.js'

// The only file that talks to Supabase about reports and photos.
// Each function either returns the result or throws a SyncError.
// Tests replace this module with an in-memory server (src/test/fakeSyncServer.js).

// supabase-js does not throw: every call resolves to { data, error, status }.
function check({ data, error, status }) {
  if (error) throw toSyncError(error, status)
  return data
}

// Creates the report row. ignoreDuplicates = ON CONFLICT DO NOTHING, so a
// retry after a lost answer is harmless. Returns false if it already existed.
export async function insertReport(row) {
  const data = check(
    await supabase
      .from('reports')
      .upsert(row, { onConflict: 'id', ignoreDuplicates: true })
      .select('id'),
  )
  return data.length > 0
}

// Last write wins: only updates if the server's copy is older than ours.
// Returns 0 when the server has a newer edit (or may not be edited any more).
export async function updateReportContent(id, content) {
  const data = check(
    await supabase
      .from('reports')
      .update(content)
      .eq('id', id)
      .lt('updated_at', content.updated_at)
      .select('id'),
  )
  return data.length
}

// Compare-and-set: changes the status only if the server still has `from`.
// Returns 0 when someone changed it first (the server's value wins).
export async function compareAndSetStatus(id, from, to) {
  const data = check(
    await supabase
      .from('reports')
      .update({ status: to })
      .eq('id', id)
      .eq('status', from)
      .select('id'),
  )
  return data.length
}

export async function deleteReportRow(id) {
  check(await supabase.from('reports').delete().eq('id', id))
}

export async function uploadPhotoFile(path, blob) {
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (error && !isAlreadyExists(error)) throw toSyncError(error)
}

export async function insertPhotoRow(row) {
  check(await supabase.from('photos').upsert(row, { onConflict: 'id', ignoreDuplicates: true }))
}

export async function deletePhotoRow(id) {
  check(await supabase.from('photos').delete().eq('id', id))
}

export async function removePhotoFiles(paths) {
  if (paths.length === 0) return
  const { error } = await supabase.storage.from(BUCKET).remove(paths)
  if (error) throw toSyncError(error)
}

export async function downloadPhotoFile(path) {
  const { data, error } = await supabase.storage.from(BUCKET).download(path)
  if (error) throw toSyncError(error)
  return data
}

// One page of rows changed after `since` (ISO time, or null for everything),
// oldest change first. from / to are row positions, both included.
async function fetchChangedSince(table, timeColumn, since, from, to) {
  let query = supabase.from(table).select('*')
  if (since) query = query.gt(timeColumn, since)
  return check(await query.order(timeColumn, { ascending: true }).range(from, to))
}

export function fetchReportsChangedSince(since, from, to) {
  return fetchChangedSince('reports', 'server_updated_at', since, from, to)
}

export function fetchPhotosChangedSince(since, from, to) {
  return fetchChangedSince('photos', 'server_updated_at', since, from, to)
}

export function fetchDeletionsSince(since, from, to) {
  return fetchChangedSince('sync_deletions', 'deleted_at', since, from, to)
}
