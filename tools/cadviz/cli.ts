/**
 * npm run cadviz -- <drawings or folders...> --building <id> [--style <file.json>]
 *
 * Writes four SVG base maps per floor (facing N, E, S, W) to src/data/<id>/maps/, with maps.json
 * describing each image. When src/data/<id>/floor-N.json exists, it is aligned with the drawing
 * and maps.json gains the matrix that places graph coordinates on each image. A preview page is
 * written to the temp folder for checking the result. Drawings themselves never enter the repo.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { format, resolveConfig } from 'prettier';
import { align, toGraph, type Alignment, type Graph } from './align.ts';
import { toDxf } from './convert.ts';
import { apply, type Affine } from './geometry.ts';
import { readLinework, type Point } from './dxf.ts';
import {
  FACINGS,
  render,
  type Facing,
  type Layout,
  type Style
} from './render.ts';
import { loadScene, roleOf, type SanitizeReport, type Scene } from './scene.ts';

type FloorMaps = {
  alignment?: Omit<Alignment, 'a' | 'b'>;
  /** Building outline in the floor graph's local feet (needs an aligned graph). */
  outline?: Array<Array<[number, number]>>;
} & Partial<Record<Facing, Layout & { file: string }>>;
type Maps = { building: string; floors: Record<string, FloorMaps> };

/** DWG/DXF files in the given files and folders; a DWG is skipped when its DXF is beside it. */
export function drawings(paths: string[]): string[] {
  const found: string[] = [];
  const walk = (p: string) => {
    if (statSync(p).isDirectory())
      readdirSync(p)
        .sort()
        .forEach((f) => walk(join(p, f)));
    else if (/\.(dwg|dxf)$/i.test(p)) found.push(p);
  };
  paths.forEach(walk);
  return found.filter(
    (p) => !/\.dwg$/i.test(p) || !found.includes(p.replace(/\.dwg$/i, '.dxf'))
  );
}

const floorOf = (file: string) =>
  /(\d+)$/.exec(basename(file).replace(/\.\w+$/, ''))?.[1];

export async function main(
  argv: string[],
  repo = process.cwd()
): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      building: { type: 'string' },
      style: { type: 'string' },
      before: { type: 'boolean' }
    }
  });
  const building = values.building ?? '';
  if (!/^[a-z0-9-]+$/.test(building) || !positionals.length) {
    console.error(
      'usage: npm run cadviz -- <drawings or folders...> --building <id> [--style file] [--before]'
    );
    return 2;
  }
  // npm runs scripts from the repo root; paths are relative to where the command was typed.
  const here = (p: string) => resolve(process.env.INIT_CWD ?? process.cwd(), p);
  const style: Partial<Style> = values.style
    ? JSON.parse(readFileSync(here(values.style), 'utf8'))
    : {};
  const data = join(repo, 'src', 'data', building);
  const out = join(data, 'maps');
  mkdirSync(out, { recursive: true });
  const index = join(out, 'maps.json');
  const maps: Maps = existsSync(index)
    ? JSON.parse(readFileSync(index, 'utf8'))
    : { building, floors: {} };
  const preview: string[] = [];
  const cleaned: string[] = [];
  let failed = 0;

  for (const file of drawings(positionals.map(here))) {
    const floor = floorOf(file);
    try {
      if (!floor)
        throw new Error('no floor number at the end of the file name');
      const dxfText = readFileSync(toDxf(file), 'utf8');
      const scene = loadScene(dxfText);
      if (!scene.rooms.length)
        throw new Error('no rooms found on the A-AREA layer');
      const graphFile = join(data, `floor-${Number(floor)}.json`);
      const graph: Graph | undefined = existsSync(graphFile)
        ? JSON.parse(readFileSync(graphFile, 'utf8'))
        : undefined;
      const fit = graph ? align(graph, scene) : undefined;
      const entry: FloorMaps = {};
      if (fit) {
        entry.alignment = {
          matched: fit.matched,
          used: fit.used,
          medianFt: fit.medianFt,
          maxFt: fit.maxFt
        };
        const r1 = (v: number) => Math.round(v * 10) / 10;
        entry.outline = scene.outline.map((ring) =>
          ring.map((p) => {
            const g = toGraph(fit, p);
            return [r1(g.x), r1(g.y)] as [number, number];
          })
        );
      }
      for (const facing of Object.keys(FACINGS) as Facing[]) {
        const { svg, layout } = render(scene, facing, style, fit);
        const name = `floor-${Number(floor)}-${facing}.svg`;
        writeFileSync(join(out, name), svg);
        entry[facing] = { file: name, ...layout };
        preview.push(
          previewCard(
            `Floor ${Number(floor)} · facing ${facing}`,
            svg,
            layout,
            graph
          )
        );
      }
      maps.floors[String(Number(floor))] = entry;
      const note = fit
        ? `, graph ${fit.used}/${fit.matched} rooms, median ${fit.medianFt} ft`
        : '';
      console.log(
        `${basename(file)}: floor ${Number(floor)}, ${scene.rooms.length} rooms${note}`
      );
      console.log(`  ${summary(scene.report)}`);
      const after = render(scene, 'N', style);
      cleaned.push(
        sanitizeSection(
          Number(floor),
          scene.report,
          after.svg,
          findPdf(repo, building, Number(floor)),
          values.before
            ? beforeSvg(dxfText, scene, after.planToPx, after.layout)
            : undefined
        )
      );
    } catch (err) {
      failed++;
      console.log(
        `${basename(file)}: skipped (${err instanceof Error ? err.message : err})`
      );
    }
  }

  const json = JSON.stringify(maps);
  writeFileSync(
    index,
    await format(json, { ...(await resolveConfig(index)), parser: 'json' })
  );
  const page = join(tmpdir(), `cadviz-${building}.html`);
  writeFileSync(page, previewPage(building, cleaned, preview));
  console.log(`wrote ${out}\npreview: ${pathToFileURL(page).href}`);
  return failed ? 1 : 0;
}

const tally = (report: SanitizeReport, use: string) => {
  const rows = report.layers.filter((l) => l.use === use);
  return {
    layers: rows.length,
    entities: rows.reduce((s, l) => s + l.entities, 0)
  };
};

/** One line: what was used, dropped unread, ignored, and how many rooms stay unlabelled. */
export function summary(report: SanitizeReport): string {
  const [u, r, i] = ['used', 'restricted', 'ignored'].map((use) =>
    tally(report, use)
  );
  const n = (v: number) => v.toLocaleString('en-US');
  return (
    `sanitized: used ${u.layers} layers (${n(u.entities)} items), ` +
    `dropped ${r.layers} restricted layers unread (${n(r.entities)} items), ` +
    `ignored ${i.layers} other layers (${n(i.entities)} items); ` +
    `${report.privateRooms} of ${report.rooms} rooms kept private (unlabelled)`
  );
}

/** The public Facilities PDF of this floor in csuc-floor-plans/, if the repo has one. */
function findPdf(
  repo: string,
  building: string,
  floor: number
): string | undefined {
  const root = join(repo, 'csuc-floor-plans');
  if (!existsSync(root)) return undefined;
  const folder = readdirSync(root).find((f) => {
    const name = f.toLowerCase();
    return (
      name === building ||
      name.startsWith(building) ||
      building.startsWith(name.slice(0, 4))
    );
  });
  const file =
    folder &&
    readdirSync(join(root, folder)).find((f) => f.endsWith(`-${floor}.pdf`));
  return file ? join(root, folder, file) : undefined;
}

const esc = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!
  );

/**
 * The Facilities drawing as it came, for --before: linework of every layer except the restricted
 * ones, which stay unread, and no text of any kind. Same frame as the cleaned map (facing N).
 * Lives only in the local preview page.
 */
export function beforeSvg(
  dxfText: string,
  scene: Scene,
  planToPx: Affine,
  layout: { width: number; height: number }
): string {
  const { strokes } = readLinework(
    dxfText,
    (layer) => roleOf(layer) !== 'restricted'
  );
  const toPlan = scene.toPlan ?? ((p: Point) => p);
  const r = (v: number) => Math.round(v * 10) / 10;
  const byUse = { used: [] as string[], ignored: [] as string[] };
  for (const stroke of strokes) {
    const d =
      'M' +
      stroke.points
        .map((p) => {
          const q = apply(planToPx, toPlan(p));
          return `${r(q.x)},${r(q.y)}`;
        })
        .join('L');
    byUse[roleOf(stroke.layer) ? 'used' : 'ignored'].push(d);
  }
  const { width: W, height: H } = layout;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    `<rect width="${W}" height="${H}" fill="#ffffff"/>` +
    `<g fill="none" stroke-width="0.7" stroke-linecap="round">` +
    `<path stroke="#8a8f98" d="${byUse.ignored.join('')}"/>` +
    `<path stroke="#1f2328" d="${byUse.used.join('')}"/>` +
    `</g></svg>`
  );
}

/** Before (the CAD drawing with --before, else the public PDF) and after, with the layer-by-layer record. */
function sanitizeSection(
  floor: number,
  report: SanitizeReport,
  svg: string,
  pdf?: string,
  before?: string
): string {
  const list = (use: string) =>
    report.layers
      .filter((l) => l.use === use)
      .map(
        (l) =>
          `<li><code>${esc(l.layer)}</code> <span>${l.entities}</span></li>`
      )
      .join('');
  const t = (use: string) => tally(report, use);
  return `<section class="clean"><h2>Floor ${floor}: what cadviz kept and what it left out</h2>
<div class="cols">
<div class="col used"><h3>Used for the map · ${t('used').layers} layers, ${t('used').entities} items</h3>
<p>Room outlines, room numbers and types, door swings, floor notes, accessibility symbols, survey points.</p><ul>${list('used')}</ul></div>
<div class="col restricted"><h3>Restricted · ${t('restricted').layers} layers, ${t('restricted').entities} items</h3>
<p>Telecom, electrical, mechanical, plumbing, structural, fire protection. Dropped by layer name; contents never read.</p><ul>${list('restricted')}</ul></div>
<div class="col ignored"><h3>Ignored · ${t('ignored').layers} layers, ${t('ignored').entities} items</h3>
<p>Title blocks, drafter details, furniture, glazing and everything else not needed for wayfinding. Also dropped unread.</p><ul>${list('ignored')}</ul></div>
</div>
<p class="private">${report.privateRooms} of ${report.rooms} rooms are private (storage, custodial, mechanical): drawn plain, never labelled or routable.</p>
${
  before
    ? `<h3 class="ba-title">Facilities CAD drawing → sanitized map</h3>
<p class="ba-note">Left of the handle: the drawing as it came, every layer except the restricted ones (never read) and no text, so no title-block or drafter details. Dark lines are the layers cadviz uses; grey lines are left out of the map. Right of the handle: the map that goes in the repo. Drag to compare.</p>
<div class="wipe" style="--cut:50%">
<div class="wipe-after">${svg}</div>
<div class="wipe-before">${before}</div>
<div class="wipe-handle"></div>
<input type="range" min="0" max="100" value="50" aria-label="Compare before and after" oninput="this.parentNode.style.setProperty('--cut', this.value + '%')">
<span class="wipe-tag left">Facilities CAD</span><span class="wipe-tag right">Sanitized map</span>
</div>
<div class="ba">
<figure><figcaption>Facilities CAD drawing (restricted layers unread, no text)</figcaption>${before}</figure>
<figure><figcaption>After: sanitized cadviz map (facing N)</figcaption>${svg}</figure>
</div>${
        pdf
          ? `<p><a href="${pathToFileURL(pdf).href}">Facilities' public PDF of this floor</a></p>`
          : ''
      }`
    : `<div class="ba">
<figure><figcaption>Before: Facilities' public PDF floor plan</figcaption>${
        pdf
          ? `<object data="${pathToFileURL(pdf).href}" type="application/pdf"><p><a href="${pathToFileURL(pdf).href}">Open the public PDF</a></p></object>`
          : '<p>No public PDF for this floor in csuc-floor-plans/.</p>'
      }</figure>
<figure><figcaption>After: sanitized cadviz map (facing N)</figcaption>${svg}</figure>
</div>`
}</section>`;
}

/** One image with the aligned graph drawn over it (preview only; never written to the repo). */
function previewCard(
  title: string,
  svg: string,
  layout: Layout,
  graph?: Graph & {
    edges?: Array<{ from: string; to: string }>;
  }
): string {
  let overlay = '';
  if (graph && layout.graphToPx) {
    const m = layout.graphToPx;
    const at = new Map(
      (graph.nodes ?? []).map((n) => [n.id, apply(m, n.position)])
    );
    const lines = (graph.edges ?? []).flatMap((e) => {
      const [p, q] = [at.get(e.from), at.get(e.to)];
      return p && q
        ? [`<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`]
        : [];
    });
    const dots = [...at].map(
      ([id, p]) =>
        `<circle cx="${p.x}" cy="${p.y}" r="3"><title>${id}</title></circle>`
    );
    overlay = `<g class="graph" stroke="#1971c2" fill="#1971c2" stroke-width="2" opacity="0.8">${lines.join('')}${dots.join('')}</g>`;
  }
  return `<figure><figcaption>${title}</figcaption>${svg.replace('</svg>', `${overlay}</svg>`)}</figure>`;
}

function previewPage(
  building: string,
  cleaned: string[],
  cards: string[]
): string {
  return `<!doctype html><meta charset="utf-8"><title>cadviz: ${building}</title>
<style>body{margin:0;padding:24px;font:14px Arial,sans-serif;background:#ececec;color:#111}
h1{margin:0 0 4px;font-size:26px}h1+p{margin:0 0 20px;color:#555}h2{margin:0 0 12px;font-size:19px}
.clean{background:#fff;border-top:4px solid #9d2235;padding:16px;margin-bottom:24px;border-radius:4px}
.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.col{border:1px solid #ddd;border-radius:4px;padding:10px}
.col h3{margin:0 0 6px;font-size:14px}.col p{margin:0 0 8px;color:#555}.col ul{margin:0;padding:0;list-style:none;max-height:180px;overflow:auto;columns:2}
.col li{font-size:12px;display:flex;justify-content:space-between;gap:8px;padding-right:8px}.col li span{color:#777}
.used{border-top:3px solid #2b8a3e}.restricted{border-top:3px solid #9d2235}.ignored{border-top:3px solid #999}
.private{margin:12px 0;color:#333}.ba{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.ba object{width:100%;height:560px;border:1px solid #ddd}
label{display:block;margin:8px 0 12px}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:16px}
figure{margin:0;background:#fff;padding:8px;border-radius:4px}figcaption{font-weight:700;margin-bottom:6px}
svg{width:100%;height:auto}
.ba-title{margin:16px 0 4px}.ba-note{margin:0 0 10px;color:#555;max-width:70em}
.wipe{position:relative;border:1px solid #ccc;margin-bottom:16px;overflow:hidden}
.wipe svg{display:block}.wipe-before{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
.wipe-handle{position:absolute;top:0;bottom:0;left:var(--cut);width:3px;margin-left:-1px;background:#9d2235;pointer-events:none}
.wipe input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}
.wipe-tag{position:absolute;bottom:8px;padding:2px 8px;background:#1f2328;color:#fff;font-weight:700;font-size:12px;pointer-events:none}
.wipe-tag.left{left:8px}.wipe-tag.right{right:8px;background:#9d2235}body:has(#g:not(:checked)) .graph{display:none}</style>
<h1>cadviz: ${esc(building)}</h1>
<p>Local preview only. The drawings and this page never leave this computer; only the cleaned SVG maps are committed.</p>
${cleaned.join('\n')}
<h2>All four facings, with the navigation graph lined up automatically</h2>
<label><input type="checkbox" id="g" checked> show the aligned navigation graph</label>
<main>${cards.join('\n')}</main>`;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
