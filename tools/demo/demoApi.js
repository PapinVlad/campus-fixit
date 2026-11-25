// DEMO MODE ONLY. Replaces src/sync/api.js with the in-memory server the
// tests use (src/test/fakeSyncServer.js), so the real sync engine runs
// unchanged against fake data. Same named exports as api.js.
import { fakeApi } from '../../src/test/fakeSyncServer.js'

export const insertReport = (...args) => fakeApi.insertReport(...args)
export const updateReportContent = (...args) => fakeApi.updateReportContent(...args)
export const compareAndSetStatus = (...args) => fakeApi.compareAndSetStatus(...args)
export const fetchReportById = (...args) => fakeApi.fetchReportById(...args)
export const fetchProfiles = (...args) => fakeApi.fetchProfiles(...args)
export const deleteReportRow = (...args) => fakeApi.deleteReportRow(...args)
export const uploadPhotoFile = (...args) => fakeApi.uploadPhotoFile(...args)
export const insertPhotoRow = (...args) => fakeApi.insertPhotoRow(...args)
export const deletePhotoRow = (...args) => fakeApi.deletePhotoRow(...args)
export const removePhotoFiles = (...args) => fakeApi.removePhotoFiles(...args)
export const downloadPhotoFile = (...args) => fakeApi.downloadPhotoFile(...args)
export const fetchReportsChangedSince = (...args) => fakeApi.fetchReportsChangedSince(...args)
export const fetchPhotosChangedSince = (...args) => fakeApi.fetchPhotosChangedSince(...args)
export const fetchDeletionsSince = (...args) => fakeApi.fetchDeletionsSince(...args)
export const fetchEventsSince = (...args) => fakeApi.fetchEventsSince(...args)
