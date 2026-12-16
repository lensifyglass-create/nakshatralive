import PDFDocument from 'pdfkit';
import type { GoalType, LanguageMode, PdfReportType } from '../src/nakshatraData';
import {
  buildFullLifeSummary,
  buildDayWiseForecastRows,
  buildYearlyMonthRows,
  type FullLifeSummaryOutput,
} from '../src/lifeSummaryEngine';
import {
  NAKSHATRAS,
  getAstroLongitudes,
} from '../src/nakshatraData';

export interface PdfGenerationParams {
  name: string;
  dob: string;
  birthTime: string;
  birthPlace: string;
  lat: number;
  lon: number;
  tzOffset: number;
  language: LanguageMode;
  goal: GoalType;
  beadsCompleted: number;
  streak: number;
  reportType: PdfReportType;
}

export interface PdfGenerationResult {
  pdfBuffer: Buffer;
  wordCount: number;
}

const GOLD = '#D4AF37';
const DARK = '#050505';
const INK = '#1A1A1A';
const MUTED = '#555555';

function parseDobParts(dob: string): { day: number; month: number; year: number } {
  // dob arrives as dd/mm/yyyy from the profile screen
  const m = dob.match(/(\d{1,4})[\/\-.](\d{1,2})[\/\-.](\d{1,4})/);
  if (!m) {
    const d = new Date();
    return { day: d.getUTCDate(), month: d.getUTCMonth() + 1, year: d.getUTCFullYear() };
  }
  const a = parseInt(m[1], 10);
  const b = parseInt(m[2], 10);
  const c = parseInt(m[3], 10);
  if (c > 995) return { day: a, month: b, year: c }; // dd/mm/yyyy
  return { day: c, month: b, year: a }; // yyyy-mm-dd fallback
}

function parseBirthTimeTo24h(birthTime: string): { hours: number; minutes: number } {
  const m = birthTime.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!m) return { hours: 12, minutes: 0 };
  let hours = parseInt(m[1], 10);
  const minutes = parseInt(m[2], 10);
  const ampm = (m[3] || '').toLowerCase();
  if (ampm === 'pm' && hours < 12) hours += 12;
  if (ampm === 'am' && hours === 12) hours = 0;
  return { hours, minutes };
}

function buildBirthDateUtc(dob: string, birthTime: string, tzOffset: number): Date {
  const { day, month, year } = parseDobParts(dob);
  const { hours, minutes } = parseBirthTimeTo24h(birthTime);
  // local birth time minus tz offset = UTC instant
  return new Date(Date.UTC(year, month - 1, day, hours, minutes) - tzOffset * 3600 * 1000);
}

function formatInrDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

function buildReportTitle(reportType: PdfReportType): { title: string; subtitle: string } {
  switch (reportType) {
    case '30day':
      return { title: '30-Day Forecast Report', subtitle: 'Day-wise Nakshatra energy forecast' };
    case '365day':
      return { title: '365-Day Forecast Report', subtitle: 'Full year Nakshatra energy forecast' };
    case 'yearly':
      return { title: 'Yearly Report', subtitle: 'Month-wise Nakshatra energy for the year' };
    case 'kundli':
    default:
      return { title: 'Kundli Report', subtitle: 'Your Janma Nakshatra life decode' };
  }
}

function drawCover(doc: PDFKit.PDFDocument, params: PdfGenerationParams, title: string, subtitle: string): void {
  doc.rect(0, 0, doc.page.width, doc.page.height).fill(DARK);
  doc.fillColor(GOLD).font('Times-Bold').fontSize(13).text('NAKSHATRA LIVE', { align: 'center' });
  doc.moveDown(6);
  doc.fillColor('#F5F2EB').font('Times-Bold').fontSize(30).text(title, { align: 'center' });
  doc.moveDown(0.5);
  doc.fillColor(GOLD).font('Times-Italic').fontSize(13).text(subtitle, { align: 'center' });
  doc.moveDown(4);
  doc.fillColor('#F5F2EB').font('Times-Bold').fontSize(18).text(params.name, { align: 'center' });
  doc.moveDown(1);
  doc.fillColor('#AAAAAA').font('Times-Roman').fontSize(11)
    .text(`DOB: ${params.dob}   |   Birth Time: ${params.birthTime}`, { align: 'center' })
    .text(`Birth Place: ${params.birthPlace}`, { align: 'center' });
  doc.moveDown(5);
  doc.fillColor('#777777').fontSize(9)
    .text(`Generated ${formatInrDate(new Date().toISOString())} - NakshatraLive`, { align: 'center' });
  doc.addPage();
}

function drawSummarySections(doc: PDFKit.PDFDocument, summary: FullLifeSummaryOutput): void {
  for (const section of summary.sections) {
    doc.fillColor(GOLD).font('Times-Bold').fontSize(15).text(section.title, { paragraphGap: 4 });
    doc.fillColor(INK).font('Times-Roman').fontSize(11).text(section.body, { lineGap: 3, paragraphGap: 10 });
  }
}

function draw30Day(doc: PDFKit.PDFDocument, params: PdfGenerationParams, birthUtc: Date, startIso: string): number {
  const rows = buildDayWiseForecastRows(
    birthUtc,
    params.lat,
    params.lon,
    params.tzOffset,
    startIso,
    30,
    params.language
  );
  let words = 0;
  doc.fillColor(GOLD).font('Times-Bold').fontSize(15).text('Day-wise Forecast (30 Days)', { paragraphGap: 8 });
  for (const row of rows) {
    const line = `${row.isoDate} - ${row.moonNakshatra} - Tara ${row.taraNumber} (${row.taraName}) - Gold ${row.goldPct}%`;
    doc.fillColor(INK).font('Times-Roman').fontSize(10).text(line, { lineGap: 2 });
    doc.fillColor(MUTED).fontSize(9).text(row.action, { lineGap: 4, paragraphGap: 6 });
    words += (line + ' ' + row.action).split(/\s+/).filter(Boolean).length;
  }
  return words;
}

function draw365Day(doc: PDFKit.PDFDocument, params: PdfGenerationParams, birthUtc: Date, startIso: string): number {
  const rows = buildDayWiseForecastRows(
    birthUtc,
    params.lat,
    params.lon,
    params.tzOffset,
    startIso,
    365,
    params.language
  );
  let words = 0;
  doc.fillColor(GOLD).font('Times-Bold').fontSize(15).text('Day-wise Forecast (365 Days)', { paragraphGap: 8 });
  for (const row of rows) {
    const line = `${row.isoDate} - ${row.moonNakshatra} - ${row.taraName} - Gold ${row.goldPct}%`;
    doc.fillColor(INK).font('Times-Roman').fontSize(8).text(line, { lineGap: 1 });
    words += line.split(/\s+/).filter(Boolean).length;
  }
  return words;
}

function drawYearly(doc: PDFKit.PDFDocument, params: PdfGenerationParams, birthUtc: Date, startIso: string): number {
  const rows = buildYearlyMonthRows(
    birthUtc,
    params.lat,
    params.lon,
    params.tzOffset,
    startIso,
    params.language
  );
  let words = 0;
  doc.fillColor(GOLD).font('Times-Bold').fontSize(15).text('Month-wise Forecast (12 Months)', { paragraphGap: 8 });
  for (const row of rows) {
    doc.fillColor(INK).font('Times-Bold').fontSize(11).text(row.monthLabel, { paragraphGap: 3 });
    doc.fillColor(MUTED).font('Times-Roman').fontSize(10)
      .text(`Gold Energy ${row.avgGoldPct}% | Best: ${row.bestDates} | Careful: ${row.carefulDates}`, { paragraphGap: 2 });
    doc.text(row.focusLine, { lineGap: 3, paragraphGap: 8 });
    words += (row.monthLabel + ' ' + row.focusLine).split(/\s+/).filter(Boolean).length;
  }
  return words;
}

export async function generateNakshatraPdfBuffer(
  params: PdfGenerationParams
): Promise<PdfGenerationResult> {
  const doc = new PDFDocument({ size: 'A4', margin: 54, info: { Title: 'NakshatraLive Report' } });

  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
  });

  const birthUtc = buildBirthDateUtc(params.dob, params.birthTime, params.tzOffset);
  const natal = getAstroLongitudes(birthUtc, params.lat, params.lon, params.tzOffset);
  const janmaNak = NAKSHATRAS[natal.moonNakshatraNum - 1];
  const janmaRashiNum = natal.moonRashiNum;

  const { getNakNameAndRashi } = await import('../src/lifeSummaryEngine');
  const rashiResolved = getNakNameAndRashi(janmaNak.id, janmaRashiNum);

  const summary = buildFullLifeSummary({
    name: params.name,
    janmaNakId: janmaNak.id,
    moonPada: natal.moonPada,
    rashiName: rashiResolved.rashi.name,
    lagnaNakId: natal.lagnaNakshatraNum,
    lagnaPada: natal.lagnaPada,
    sunNakId: natal.sunNakshatraNum,
    sunPada: 1,
    naamAkshar: janmaNak.akshar[natal.moonPada - 1] || janmaNak.akshar[0] || '',
    goal: params.goal,
    birthPlace: params.birthPlace,
    language: params.language,
    beadsCompleted: params.beadsCompleted,
    streak: params.streak,
  });

  const { title, subtitle } = buildReportTitle(params.reportType);
  drawCover(doc, params, title, subtitle);
  drawSummarySections(doc, summary);
  let wordCount = summary.totalWords;

  const todayIso = new Date().toISOString().slice(0, 10);
  if (params.reportType === '30day') {
    wordCount += draw30Day(doc, params, birthUtc, todayIso);
  } else if (params.reportType === '365day') {
    wordCount += draw365Day(doc, params, birthUtc, todayIso);
  } else if (params.reportType === 'yearly') {
    wordCount += drawYearly(doc, params, birthUtc, todayIso);
  }

  doc.end();
  const pdfBuffer = await done;
  return { pdfBuffer, wordCount };
}
