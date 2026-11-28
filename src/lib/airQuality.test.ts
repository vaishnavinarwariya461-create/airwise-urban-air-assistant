import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE_ACTION_PLAN,
  buildBaselinePlan,
  calculateAdoptedImpact,
  calculateThermalInversionRisk,
  CITY_PRESETS,
  estimateVentilationWindow,
  getAqiSeverity,
  sanitizeShortText,
  validateCityQuery,
  validateHouseholdProfile,
} from './airQuality';
import { formatActionPlanText } from './planExport';

test('buildBaselinePlan adapts ventilation verdict to city smog severity', () => {
  const delhiPlan = buildBaselinePlan(CITY_PRESETS[0]);
  assert.equal(delhiPlan.city, 'New Delhi');
  assert.match(delhiPlan.ventilationVerdict, /Keep exterior windows sealed/);
  assert.equal(delhiPlan.actions.length, BASELINE_ACTION_PLAN.length);

  const london = CITY_PRESETS.find((c) => c.city === 'London');
  assert.ok(london);
  const londonPlan = buildBaselinePlan(london);
  assert.match(londonPlan.ventilationVerdict, /Brief 15-minute cross-ventilation/);
});

test('getAqiSeverity maps AQI brackets to explicit non-hue-only labels', () => {
  assert.equal(getAqiSeverity(35).level, 'good');
  assert.equal(getAqiSeverity(35).shortCode, 'NOMINAL');

  assert.equal(getAqiSeverity(85).level, 'moderate');
  assert.equal(getAqiSeverity(130).level, 'unhealthy_sensitive');
  assert.equal(getAqiSeverity(185).level, 'unhealthy');
  assert.equal(getAqiSeverity(260).level, 'very_unhealthy');
  assert.equal(getAqiSeverity(340).level, 'hazardous');
});

test('calculateThermalInversionRisk detects stagnant cold winter inversions', () => {
  assert.equal(calculateThermalInversionRisk(8, 3.5, 165), 'Severe');
  assert.equal(calculateThermalInversionRisk(4, 5.5, 80), 'High');
  assert.equal(calculateThermalInversionRisk(12, 11, 45), 'Moderate');
  assert.equal(calculateThermalInversionRisk(19, 18, 18), 'Low');
});

test('estimateVentilationWindow finds the cleanest 2-hour window and handles short arrays safely', () => {
  const emptyWin = estimateVentilationWindow([]);
  assert.equal(emptyWin.shouldKeepSealed, true);
  assert.equal(emptyWin.bestStartHour, '13:00');

  const singleWin = estimateVentilationWindow([{ hourLabel: '12:00', pm25: 25 }]);
  assert.equal(singleWin.shouldKeepSealed, true);

  const cleanDay = [
    { hourLabel: '08:00', pm25: 42 },
    { hourLabel: '10:00', pm25: 35 },
    { hourLabel: '13:00', pm25: 18 },
    { hourLabel: '14:00', pm25: 20 },
    { hourLabel: '20:00', pm25: 55 },
  ];
  const win = estimateVentilationWindow(cleanDay);
  assert.equal(win.bestStartHour, '13:00');
  assert.equal(win.bestAvgPm25, 19);
  assert.equal(win.shouldKeepSealed, false);
  assert.equal(win.worstHour, '20:00');

  const severeDay = cleanDay.map((pt) => ({ ...pt, pm25: pt.pm25 * 4 }));
  assert.equal(estimateVentilationWindow(severeDay).shouldKeepSealed, true);
});

test('calculateAdoptedImpact computes diminishing-returns personal exposure, 82% cap, and community scaling', () => {
  const zeroImpact = calculateAdoptedImpact(BASELINE_ACTION_PLAN, [], 180, 4, 100);
  assert.equal(zeroImpact.adoptedCount, 0);
  assert.equal(zeroImpact.personalExposureReductionPct, 0);
  assert.equal(zeroImpact.householdCo2eSavedKgPerDay, 0);

  const twoActions = calculateAdoptedImpact(
    BASELINE_ACTION_PLAN,
    ['baseline-1', 'baseline-2'],
    180,
    4,
    100,
  );
  assert.equal(twoActions.adoptedCount, 2);
  // 1 - (1 - 0.24)*(1 - 0.34) = 1 - 0.5016 = 49.84% -> 50%
  assert.equal(twoActions.personalExposureReductionPct, 50);
  assert.ok(twoActions.pm25DoseAvoidedUgM3 > 50);
  assert.ok(twoActions.communityCo2eSavedKgPer90Days > 1000);

  const extremeActions = Array.from({ length: 8 }, (_, idx) => ({
    ...BASELINE_ACTION_PLAN[0],
    id: `max-${idx}`,
    pm25ExposureReductionPct: 45,
  }));
  const capped = calculateAdoptedImpact(
    extremeActions,
    extremeActions.map((a) => a.id),
    200,
    4,
    250,
  );
  assert.equal(capped.personalExposureReductionPct, 82);
});

test('validateHouseholdProfile rejects invalid fields and sanitizes valid profiles', () => {
  assert.equal(validateHouseholdProfile(null).valid, false);
  assert.equal(
    validateHouseholdProfile({
      householdSize: 20,
      sensitiveGroups: [],
      commuteMode: 'personal_car',
      homeSetup: 'apartment_hepa',
      dailyPriority: 'school_commute',
      lifestyleNotes: 'test',
    }).valid,
    false,
  );
  assert.equal(
    validateHouseholdProfile({
      householdSize: 3,
      sensitiveGroups: 'invalid',
      commuteMode: 'personal_car',
      homeSetup: 'apartment_hepa',
      dailyPriority: 'school_commute',
    }).valid,
    false,
  );
  assert.equal(
    validateHouseholdProfile({
      householdSize: 3,
      sensitiveGroups: [],
      commuteMode: 'rocket',
      homeSetup: 'apartment_hepa',
      dailyPriority: 'school_commute',
    }).valid,
    false,
  );
  assert.equal(
    validateHouseholdProfile({
      householdSize: 3,
      sensitiveGroups: [],
      commuteMode: 'personal_car',
      homeSetup: 'igloo',
      dailyPriority: 'school_commute',
    }).valid,
    false,
  );
  assert.equal(
    validateHouseholdProfile({
      householdSize: 3,
      sensitiveGroups: [],
      commuteMode: 'personal_car',
      homeSetup: 'apartment_hepa',
      dailyPriority: 'invalid_priority',
    }).valid,
    false,
  );

  const valid = validateHouseholdProfile({
    householdSize: 4,
    sensitiveGroups: ['school_children', 'invalid_group'],
    commuteMode: 'public_transit',
    homeSetup: 'natural_ventilation',
    dailyPriority: 'indoor_comfort',
    lifestyleNotes: 'Walks dog\n\naround 6pm',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.profile?.sensitiveGroups, ['school_children']);
  assert.equal(valid.profile?.lifestyleNotes, 'Walks dog around 6pm');
});

test('sanitizeShortText and validateCityQuery enforce safe input bounds', () => {
  assert.equal(sanitizeShortText('hello\u0000\n  world', 8), 'hello wo');
  assert.equal(sanitizeShortText(12345, 20), '');

  assert.equal(validateCityQuery('a').valid, false);
  assert.equal(validateCityQuery('<script>alert(1)</script>').valid, false);
  const ok = validateCityQuery('  Salt Lake City, UT  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.cleanCity, 'Salt Lake City, UT');
});

test('formatActionPlanText formats plan summary, ventilation verdict, and adoption markers', () => {
  const output = formatActionPlanText(
    {
      city: 'Milan',
      generatedAt: '08:15',
      summary: 'High morning inversion.',
      ventilationVerdict: 'Ventilate briefly at 14:00.',
      actions: BASELINE_ACTION_PLAN.slice(0, 2),
    },
    ['baseline-1'],
  );

  assert.match(output, /AirWise Family Winter Smog Plan — Milan/);
  assert.match(output, /1\. \[ADOPTED\] Shift outdoor errands/);
  assert.match(output, /2\. \[OPTIONAL\] Seal bedroom window frames/);
  assert.match(output, /Personal impact:/);
  assert.match(output, /Community impact:/);
});

