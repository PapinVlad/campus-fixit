// A person's name for the screens: the profile's full name, else the email,
// else `fallback` (profile not synced to this device yet).
export function nameOf(profile, fallback = 'Someone') {
  return profile?.fullName || profile?.email || fallback
}
