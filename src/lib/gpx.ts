import type { FilterConfig, GpsPoint, RunRecord } from '../types';
import { calculateSplits, processTrack } from './gps-filter';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportRunToGpx(run: RunRecord, useRaw = false): string {
  const pts = useRaw ? run.rawTrack : run.filteredTrack;
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="StrideSolo" xmlns="http://www.topografix.com/GPX/1/1">',
    '  <metadata>',
    `    <name>${escapeXml(run.name)}</name>`,
    `    <time>${new Date(run.createdAt).toISOString()}</time>`,
    '  </metadata>',
    '  <trk>',
    `    <name>${escapeXml(run.name)}${useRaw ? ' (Raw GPS)' : ' (Kalman Filtered)'}</name>`,
    '    <type>running</type>',
    '    <trkseg>',
  ];

  for (const p of pts) {
    lines.push(
      `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">`,
      `        <ele>${p.ele.toFixed(1)}</ele>`,
      `        <time>${new Date(p.time).toISOString()}</time>`,
      `      </trkpt>`
    );
  }

  lines.push('    </trkseg>', '  </trk>', '</gpx>');
  return lines.join('\n');
}

export function exportRunToGeoJson(run: RunRecord): string {
  const feature = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          name: run.name,
          source: 'filtered',
          distanceM: run.distanceM,
          durationS: run.durationS,
          eleGainM: run.eleGainM,
          confidenceScore: run.accuracyStats.confidenceScore,
        },
        geometry: {
          type: 'LineString',
          coordinates: run.filteredTrack.map((p) => [p.lon, p.lat, p.ele]),
        },
      },
      {
        type: 'Feature',
        properties: { name: `${run.name} (Raw)`, source: 'raw' },
        geometry: {
          type: 'LineString',
          coordinates: run.rawTrack.map((p) => [p.lon, p.lat, p.ele]),
        },
      },
    ],
  };
  return JSON.stringify(feature, null, 2);
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseGpxToRun(xmlText: string, filename: string, filterConfig: FilterConfig): RunRecord {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const trkpts = Array.from(doc.querySelectorAll('trkpt'));
  if (trkpts.length < 2) {
    throw new Error('No valid trackpoints found in GPX file.');
  }

  const nameNode = doc.querySelector('trk > name') || doc.querySelector('metadata > name');
  const baseName = nameNode?.textContent?.trim() || filename.replace(/\.gpx$/i, '') || 'Imported Run';

  const now = Date.now();
  const rawTrack: GpsPoint[] = trkpts.map((el, idx) => {
    const lat = parseFloat(el.getAttribute('lat') || '0');
    const lon = parseFloat(el.getAttribute('lon') || '0');
    const ele = parseFloat(el.querySelector('ele')?.textContent || '0') || 0;
    const timeStr = el.querySelector('time')?.textContent;
    const parsedTime = timeStr ? Date.parse(timeStr) : NaN;
    const time = Number.isFinite(parsedTime) ? parsedTime : now + idx * 1000;
    const hdop = parseFloat(el.querySelector('hdop')?.textContent || '1.4');
    const accuracy = Math.max(3, Math.min(40, hdop * 4.5));
    return { lat, lon, ele, time, accuracy };
  });

  const processed = processTrack(rawTrack, filterConfig);
  const start = processed.filtered[0]?.time ?? rawTrack[0].time;
  const end = processed.filtered[processed.filtered.length - 1]?.time ?? rawTrack[rawTrack.length - 1].time;
  const durationS = Math.max(1, (end - start) / 1000);
  const distanceM = processed.stats.filteredDistanceM;
  const avgPace = distanceM > 0 ? durationS / (distanceM / 1000) : 0;
  const splits = calculateSplits(processed.filtered, 1000);
  const bestPace = splits.reduce((min, s) => (s.paceSecPerKm > 0 && s.paceSecPerKm < min ? s.paceSecPerKm : min), avgPace);

  return {
    id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: baseName,
    createdAt: start,
    durationS,
    elapsedS: durationS,
    distanceM,
    rawDistanceM: processed.stats.rawDistanceM,
    eleGainM: processed.eleGainM,
    eleLossM: processed.eleLossM,
    avgPaceSecPerKm: avgPace,
    bestPaceSecPerKm: bestPace || avgPace,
    calories: Math.round((distanceM / 1000) * 62),
    rawTrack: processed.rawTagged,
    filteredTrack: processed.filtered,
    laps: [],
    splits,
    accuracyStats: processed.stats,
    source: 'imported',
    presetUsed: filterConfig.preset,
  };
}
