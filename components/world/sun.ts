// When the sun rises and how high it climbs, from the date and the place: the usual almanac formulas, good to a minute or two.
import type { Place } from "./live-weather";

const RAD = Math.PI / 180;
/** Hours of the device's clock. `noon` is the height of the sun at midday in degrees. */
export type SunDay = { rise: number; set: number; noon: number };
/** The even day that the sky is drawn for: sunrise at six, sunset at eighteen. */
export const EVEN_DAY: SunDay = { rise: 6, set: 18, noon: 65.8 };

export function sunDay(date: Date, { lat, lon }: Pick<Place, "lat" | "lon">): SunDay {
  const day = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 864e5), b = 2 * Math.PI * (day - 81) / 365.24;
  const tilt = -23.44 * Math.cos(2 * Math.PI * (day + 10) / 365.24), equation = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const zone = -date.getTimezoneOffset() / 60;
  // A clock hours away from the place (a VPN, or no place known): the sun then keeps to the clock.
  const east = Math.abs(lon / 15 - zone) > 3.5 ? zone * 15 : lon, noon = 12 + zone - east / 15 - equation / 60;
  const c = (Math.sin(-.833 * RAD) - Math.sin(lat * RAD) * Math.sin(tilt * RAD)) / (Math.cos(lat * RAD) * Math.cos(tilt * RAD));
  // Beyond the polar circles the sun may stay up or down all day: an hour and a half of the other is left, so that the sky still moves.
  const half = Math.max(.75, Math.min(11.25, Math.acos(Math.max(-1, Math.min(1, c))) / RAD / 15));
  return { rise: noon - half, set: noon + half, noon: 90 - Math.abs(lat - tilt) };
}

/** The hour of the even day with the sun where it is now: 6 at sunrise, 12 at midday, 18 at sunset. */
export function skyHour(hour: number, { rise, set }: SunDay) {
  const long = set - rise, since = ((hour - rise) % 24 + 24) % 24;
  return (since < long ? 6 + 12 * since / long : 18 + 12 * (since - long) / (24 - long)) % 24;
}
