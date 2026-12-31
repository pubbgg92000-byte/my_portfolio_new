// The weather outside the visitor's window: what app/api/live-weather sends and use-live-weather.ts reads. No React, the server reads it too.
import type { Weather } from "./climate";

export type Place = { lat: number; lon: number; name: string };
export type LiveWeather = Place & {
  weather: Weather; /** °C */ temperature: number; /** Share of the sky, 0 to 1. */ cloud: number; /** mm an hour */ rain: number; /** km/h */ wind: number;
};
/** Until the answer is here, and if none comes. */
export const HOME_PLACE: Place = { lat: 17.4, lon: 78.5, name: "Hyderabad" };

/** The WMO weather codes as the four kinds of weather there are here. Fog counts as cloudy, thunder and hail as rain. */
export function kindOf(code: number): Weather {
  if (code >= 71 && code <= 77 || code === 85 || code === 86) return "snow";
  if (code >= 51) return "rain";
  return code >= 2 ? "cloudy" : "clear";
}
/** The wind of the scenery, where 1 is a light breeze and 3 a storm. */
export const windOf = (kmh: number) => Math.max(.3, Math.min(3, kmh / 12));
