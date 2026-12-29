import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  buildBirthDateUtc,
  calculateDailyScores,
  calculateTaraBala,
  getAstroLongitudes,
  getNatalChartHouses,
  getTaraLifeSignals,
} from './nakshatraData';
import { buildDayWiseForecastRows } from './lifeSummaryEngine';

test('Tara counts inclusively across all nakshatras', () => {
  for (let birth = 1; birth <= 27; birth++) {
    for (let offset = 0; offset < 27; offset++) {
      const live = ((birth - 1 + offset) % 27) + 1;
      assert.equal(calculateTaraBala(live, birth), (offset % 9) + 1);
    }
  }
});

test('daily scores use the specified base, modifiers, offsets, and bounds', () => {
  const astro = { illumination: 64, moonPada: 2, tithiNumber: 14 };
  const result = calculateDailyScores(2, astro);
  assert.deepEqual(result, { goldEnergyPct: 90, signalScores: [85, 92, 95, 81, 95, 89] });
  assert.deepEqual(getTaraLifeSignals(2, 'English', astro).signals.map((signal) => signal.pct), result.signalScores);
  assert.equal(calculateDailyScores(7, { illumination: 0, moonPada: 1, tithiNumber: 5 }).goldEnergyPct, 24);
  assert.equal(calculateDailyScores(9, { illumination: 100, moonPada: 4, tithiNumber: 4 }).goldEnergyPct, 95);
  assert.throws(() => calculateDailyScores(0, astro), RangeError);
  const bases = [55, 78, 32, 72, 38, 80, 28, 75, 85];
  for (let tara = 1; tara <= 9; tara++) {
    const modifier = 6 + 2 + 4 - ([3, 5, 7].includes(tara) ? 5 : 0);
    assert.equal(calculateDailyScores(tara, astro).goldEnergyPct, Math.min(95, bases[tara - 1] + modifier));
  }
  assert.notEqual(result.goldEnergyPct, calculateDailyScores(2, { ...astro, moonPada: 1 }).goldEnergyPct);
  assert.notEqual(result.goldEnergyPct, calculateDailyScores(2, { ...astro, tithiNumber: 13 }).goldEnergyPct);
  assert.notEqual(result.goldEnergyPct, calculateDailyScores(2, { ...astro, illumination: 54 }).goldEnergyPct);
});

test('birth year and all chart placements come from birth data', () => {
  const date = buildBirthDateUtc({
    dobDay: '15', dobMonth: '6', dobYear: '2030',
    birthHour: '12', birthMinute: '30', birthAmPm: 'PM', city: null,
  });
  assert.equal(date.toISOString(), '2030-06-15T07:00:00.000Z');
  const astro = getAstroLongitudes(date, 28.61, 77.2, 5.5);
  const houses = getNatalChartHouses(date, astro.lagnaRashiNum);
  assert.equal(houses.length, 12);
  assert.deepEqual(houses.map((house) => house.rashiNumber),
    Array.from({ length: 12 }, (_, i) => ((astro.lagnaRashiNum - 1 + i) % 12) + 1));
  assert.equal(houses.find((house) => house.planets.includes('चं'))?.rashiNumber, astro.moonRashiNum);
  assert.equal(houses.find((house) => house.planets.includes('सू'))?.rashiNumber, astro.sunRashiNum);
  assert.equal(houses.find((house) => house.planets.includes('शु'))?.rashiNumber, astro.venusRashiNum);
  assert.equal(houses.find((house) => house.planets.includes('बु'))?.rashiNumber, astro.mercuryRashiNum);
  assert.equal(houses.flatMap((house) => house.planets).length, 9);
});

test('forecast gold scores use each forecast date and birth nakshatra', () => {
  const birth = new Date('1997-05-14T01:55:00Z');
  const rows = buildDayWiseForecastRows(birth, 19.076, 72.8777, 5.5, '2026-12-29', 30, 'English');
  const natal = getAstroLongitudes(birth, 19.076, 72.8777, 5.5);
  for (const row of rows) {
    const transit = getAstroLongitudes(new Date(`${row.isoDate}T06:30:00Z`), 19.076, 72.8777, 5.5);
    const tara = calculateTaraBala(transit.moonNakshatraNum, natal.moonNakshatraNum);
    assert.equal(row.goldPct, calculateDailyScores(tara, transit).goldEnergyPct);
  }
});
