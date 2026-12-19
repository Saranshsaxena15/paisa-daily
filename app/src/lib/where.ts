import * as Location from 'expo-location';
import type { Place } from './types';

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

/** Current place as a short label like "Indiranagar, Bengaluru". Null if denied or unavailable. */
export async function currentPlace(): Promise<{ place: Place | null; error?: string }> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return { place: null, error: 'Location permission is off.' };
    const pos = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      12000,
    );
    const { latitude, longitude } = pos.coords;
    let label = '';
    try {
      const [addr] = await withTimeout(Location.reverseGeocodeAsync({ latitude, longitude }), 8000);
      if (addr) {
        const near = addr.name && !/^\d+$/.test(addr.name) ? addr.name : addr.street;
        const area = addr.district || addr.subregion;
        label = [near, area, addr.city].filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 2).join(', ');
      }
    } catch {
      // keep coordinates only
    }
    return { place: { label: label || `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`, latitude, longitude } };
  } catch {
    return { place: null, error: "Couldn't get your location." };
  }
}
