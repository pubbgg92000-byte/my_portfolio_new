// The weather where the visitor is, for the 3D world. Vercel knows the city of a request; only its coordinates, rounded to half a degree
// (some 50 km), go to Open-Meteo, and nothing is stored. Open-Meteo is free for sites like this one, needs no key and asks to be named.
import { HOME_PLACE, kindOf, type LiveWeather } from "@/components/world/live-weather";

const half = (v: number) => Math.round(v * 2) / 2;

export async function GET(request: Request) {
  const h = request.headers, lat = Number(h.get("x-vercel-ip-latitude") ?? NaN), lon = Number(h.get("x-vercel-ip-longitude") ?? NaN), known = Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  let name = HOME_PLACE.name;
  if (known) try { name = decodeURIComponent(h.get("x-vercel-ip-city") ?? "").slice(0, 60); } catch { name = ""; }
  const place = known ? { lat: half(lat), lon: half(lon), name } : HOME_PLACE;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,precipitation,weather_code,cloud_cover,wind_speed_10m`;
    const response = await fetch(url, { next: { revalidate: 600 }, signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(String(response.status));
    const { current: c } = await response.json() as { current: Record<string, number> };
    const numbers = [c.temperature_2m, c.weather_code, c.cloud_cover, c.wind_speed_10m];
    if (!numbers.every(Number.isFinite)) throw new Error("incomplete");
    const live: LiveWeather = { ...place, weather: kindOf(c.weather_code), temperature: Math.round(c.temperature_2m), cloud: c.cloud_cover / 100, rain: (c.precipitation || 0) * 4, wind: c.wind_speed_10m };
    return Response.json(live, { headers: { "Cache-Control": "private, max-age=600" } });
  } catch {
    return Response.json({ error: "No weather at the moment." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
