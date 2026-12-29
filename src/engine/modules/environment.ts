import { clamp, cos, DEG, exp, sin, TAU } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime, Upcoming } from '../core/types';
import { PARAMS as P } from '@/seed/params';

export const PRESETS = ['auto', 'clear', 'haze', 'rain', 'fog', 'windy', 'squall', 'storm', 'swell'] as const;
export type Preset = (typeof PRESETS)[number];
interface Storm { at: SimTime; half: number; wind: number; rain: number; bias: number; event?: number; /** the order that made it */ from?: number; told: boolean }
export interface EnvState {
  preset: Preset; storms: Storm[];
  wind: number; noise: number; fast: number; dir: number; dirNoise: number;
  vis: number; rain: number; hs: number; temp: number; cloud: number; fog: number;
  tideTrim: number; lastTide: number; rising: boolean;
}

export function tideAt(time: SimTime): number {
  const h = (time - P.tide.epoch) / 3600;
  let z: number = P.tide.meanLevel;
  for (const c of P.tide.constituents) z += c.a * cos((c.speed * h - c.phase) * DEG);
  return z;
}
/** Next high or low water after a time. */
export function nextTurn(from: SimTime, high: boolean): { at: SimTime; level: number } {
  const s = high ? 1 : -1;
  let t = from + 60, a = tideAt(from) * s, b = tideAt(t) * s;
  for (let i = 0; i < 2000; i++) {
    const c = tideAt(t + 60) * s;
    if (b > a && b >= c) return { at: t, level: b * s };
    a = b; b = c; t += 60;
  }
  return { at: t, level: b * s };
}
export const localHour = (time: SimTime) => (((time + P.localOffset) % 86400 + 86400) % 86400) / 3600;

function storm(s: Storm[], t: SimTime, forecast = false) {
  let wind = 0, rain = 0;
  for (const x of s) {
    const d = (t - x.at - (forecast ? x.bias * 3600 : 0)) / x.half;
    if (d > -3 && d < 3) { const f = exp(-d * d); wind = Math.max(wind, x.wind * f * (forecast ? 1 + x.bias * 0.12 : 1)); rain = Math.max(rain, x.rain * f * f); }
  }
  return { wind, rain };
}
const breeze = (t: SimTime) => Math.max(0, cos(((localHour(t) - P.weather.breezePeakHour) / 24) * TAU)) * P.weather.breeze;

const FIXED: Record<Exclude<Preset, 'auto'>, { wind: number; vis: number; rain: number; hs: number; cloud: number }> = {
  clear: { wind: 4, vis: 20000, rain: 0, hs: 0.5, cloud: 0.1 },
  haze: { wind: 3, vis: 4500, rain: 0, hs: 0.5, cloud: 0.35 },
  rain: { wind: 8, vis: 3500, rain: 14, hs: 1.0, cloud: 0.95 },
  fog: { wind: 1.5, vis: 350, rain: 0, hs: 0.4, cloud: 0.6 },
  windy: { wind: 15, vis: 14000, rain: 0, hs: 1.5, cloud: 0.4 },
  squall: { wind: 21, vis: 2000, rain: 35, hs: 1.5, cloud: 1 },
  storm: { wind: 26, vis: 1500, rain: 45, hs: 3.4, cloud: 1 },
  swell: { wind: 7, vis: 15000, rain: 0, hs: 2.8, cloud: 0.3 },
};

export const environment: Module<EnvState> = {
  id: 'weather', period: 1,
  create(ctx) {
    const r = ctx.rng('weather');
    const storms: Storm[] = [];
    let t = ctx.time;
    while (t < ctx.time + 60 * 86400) {
      t += Math.max(1.2 * 86400, r.exp((14 / P.weather.stormsPer14Days) * 86400));
      storms.push({ at: Math.round(t), half: r.range(2, 6) * 3600, wind: r.range(15, 27), rain: r.range(8, 45), bias: r.normal(0, 0.8), told: false });
    }
    const run = ctx.scenario, s: EnvState = {
      preset: 'auto', storms: run?.setup.calm ? storms.filter((x) => x.at > run.from + (run.hours + 60) * 3600) : storms, wind: P.weather.calmWind, noise: 0, fast: 0, dir: 215, dirNoise: 0, vis: 14000, rain: 0, hs: P.weather.swell,
      temp: P.weather.airTemp - 3, cloud: 0.25, fog: 0, tideTrim: 0, lastTide: tideAt(ctx.time - 1), rising: true,
    };
    publish(ctx, s);
    return s;
  },
  step(ctx, s) {
    const r = ctx.rng('weather');
    if (ctx.time % 60 === 0) {
      s.noise = s.noise * 0.985 + r.normal(0, 0.22);
      s.dirNoise = s.dirNoise * 0.99 + r.normal(0, 1.4);
      const h = localHour(ctx.time);
      const st = storm(s.storms, ctx.time);
      if (s.preset === 'auto') for (const x of s.storms) if (!x.told && ctx.time > x.at - 2 * x.half) { x.told = true; x.event = ctx.emit('weather.storm', 'SEA', { wind: Math.round(x.wind) }, x.from); ctx.set('env.cause', x.event, x.event); }
      let goal: { wind: number; vis: number; rain: number; hs: number; cloud: number };
      if (s.preset === 'auto') {
        // Fog forms on calm, humid mornings and burns off with the sun.
        if (h > 3 && h < 3.02) s.fog = r.chance(0.12) ? r.range(0.5, 1) : 0;
        const fog = h > 3 && h < 9 && st.wind < 4 ? s.fog * Math.max(0, 1 - Math.abs(h - 6) / 3) : 0;
        const wind = Math.max(0.4, Math.max(P.weather.calmWind + breeze(ctx.time) + s.noise, st.wind + s.noise));
        goal = { wind, rain: st.rain > 1 ? st.rain : 0, vis: clamp(16000 / (1 + st.rain * 0.12) / (1 + fog * 40), 150, 20000), hs: P.weather.swell + 0.012 * wind * wind * 0.35, cloud: clamp(0.2 + st.wind / 20 + s.noise * 0.08, 0.05, 1) };
      } else { const f = FIXED[s.preset]; goal = { ...f, wind: Math.max(0.3, f.wind + s.noise * 0.5) }; }
      const k = s.preset === 'auto' ? 1 : 0.2; // a chosen weather arrives over about ten minutes, not at once
      s.wind += (goal.wind - s.wind) * Math.max(k * 0.5, 0.1);
      s.rain += (goal.rain - s.rain) * 0.2; if (s.rain < 0.05) s.rain = 0;
      s.vis += (goal.vis - s.vis) * 0.15;
      s.hs += (goal.hs - s.hs) * 0.03; // the sea answers more slowly than the wind
      s.cloud += (goal.cloud - s.cloud) * 0.1;
      s.dir = 215 + s.dirNoise + (st.wind > 10 ? 15 : 0);
      s.temp += (P.weather.airTemp + 3.5 * cos(((h - 14.5) / 24) * TAU) - s.rain * 0.05 - s.temp) * 0.02;
    }
    s.fast = s.fast * 0.9 + r.normal(0, 0.09);
    publish(ctx, s);
    const tide = tideAt(ctx.time);
    const rising = tide > s.lastTide;
    if (rising !== s.rising) { ctx.emit(rising ? 'tide.low' : 'tide.high', 'SEA', { level: Math.round(tide * 100) / 100 }); s.rising = rising; }
    s.lastTide = tide;
  },
  commands: {
    /** A storm at a chosen time, so that the forecast shows it and the port can prepare. */
    storm(ctx, s, cmd, event) {
      const v = cmd.value as { hours?: number; wind?: number; rain?: number; half?: number }, at = Math.round(ctx.time + clamp(Number(v?.hours) || 6, 0.5, 72) * 3600), half = clamp(Number(v?.half) || 3, 0.5, 8) * 3600;
      s.preset = 'auto'; s.storms = [...s.storms.filter((x) => Math.abs(x.at - at) > 30 * 3600), { at, half, wind: clamp(Number(v?.wind) || 24, 8, 32), rain: clamp(Number(v?.rain ?? 20), 0, 60), bias: 0, told: false }].sort((a, b) => a.at - b.at); const e = event(); s.storms.find((x) => x.at === at)!.from = e; ctx.set('env.cause', e, e);
    },
    preset(ctx, s, cmd, event) {
      if (!PRESETS.includes(cmd.value as Preset)) return refuse('refuse.unknown', { action: String(cmd.value) });
      s.preset = cmd.value as Preset;
      const e = event();
      ctx.set('env.cause', e, e);
      for (const k of ['ENV.WIND', 'ENV.GUST', 'ENV.VIS', 'ENV.HS', 'ENV.RAIN']) { const v = ctx.reading(k); if (v !== undefined) ctx.point(k, v, 'good', e); }
    },
  },
  upcoming(ctx): Upcoming[] {
    const hw = nextTurn(ctx.time, true), lw = nextTurn(ctx.time, false);
    return [{ at: hw.at, kind: 'highWater', asset: 'SEA', label: hw.level.toFixed(1) }, { at: lw.at, kind: 'lowWater', asset: 'SEA', label: lw.level.toFixed(1) }];
  },
  view(ctx, s) {
    const forecast = Array.from({ length: 25 }, (_, i) => {
      const t = ctx.time + i * 3600, st = storm(s.storms, t, true);
      return { t, wind: s.preset === 'auto' ? Math.max(P.weather.calmWind + breeze(t), st.wind) : FIXED[s.preset].wind, rain: s.preset === 'auto' ? st.rain : FIXED[s.preset].rain, tide: tideAt(t) };
    });
    return { preset: s.preset, cloud: s.cloud, forecast, rising: s.rising, hw: nextTurn(ctx.time, true), lw: nextTurn(ctx.time, false) };
  },
};

function publish(ctx: Ctx, s: EnvState) {
  const cause = ctx.causeOf('env.cause');
  const gust = Math.max(0, s.wind * (1 + 0.18 + 0.22 * clamp(s.fast, -1, 2)));
  const now = Math.max(0, s.wind * (1 + 0.12 * clamp(s.fast, -2, 2)));
  const tide = tideAt(ctx.time);
  const rate = (tideAt(ctx.time + 300) - tide) / 300; // m/s of level, positive on the flood
  const current = rate * 2600; // about 0.6 m/s at springs across the outer channel
  const sea = tide + ctx.num('env.wave'); // a tsunami adds its own waves to the tide
  ctx.set('env.tide', sea); ctx.set('env.wind', now); ctx.set('env.gust', gust); ctx.set('env.wdir', s.dir);
  ctx.set('env.vis', s.vis); ctx.set('env.rain', s.rain); ctx.set('env.hs', s.hs); ctx.set('env.temp', s.temp); ctx.set('env.cloud', s.cloud);
  ctx.set('env.current', current); ctx.set('env.hsin', s.hs * P.weather.basinWaveFactor);
  const h = localHour(ctx.time);
  ctx.set('env.sun', Math.max(0, sin(((h - 6) / 12) * (TAU / 2))) * (h > 6 && h < 18 ? 1 : 0));
  if (ctx.time % 5 && ctx.reading('ENV.TIDE') !== undefined) { ctx.point('ENV.WIND', now, 'good', cause); ctx.point('ENV.GUST', gust, 'good', cause); return; }
  ctx.point('ENV.TIDE', sea, 'good', ctx.causeOf('env.wave')); ctx.point('ENV.WIND', now, 'good', cause); ctx.point('ENV.GUST', gust, 'good', cause); ctx.point('ENV.WDIR', s.dir);
  ctx.point('ENV.VIS', s.vis, 'good', cause); ctx.point('ENV.RAIN', s.rain, 'good', cause); ctx.point('ENV.HS', s.hs, 'good', cause); ctx.point('ENV.HSIN', s.hs * P.weather.basinWaveFactor);
  ctx.point('ENV.TEMP', s.temp); ctx.point('ENV.CURRENT', current);
}
