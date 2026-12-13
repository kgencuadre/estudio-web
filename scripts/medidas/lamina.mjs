// Junta las capturas de un ancho en una sola imagen para mirarlas de una vez.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const SHEET_WIDTH = 1800;
const COLUMNS = 6;

export async function saveContactSheet(browser, folder, fileName, rows) {
  const cards = await Promise.all(rows.map(async (row) => {
    const image = (await readFile(join(folder, row.file))).toString('base64');
    return `<figure><figcaption>${row.screen}</figcaption><div><img src="data:image/png;base64,${image}"></div></figure>`;
  }));
  const page = await browser.newPage({ viewport: { width: SHEET_WIDTH, height: 800 } });
  await page.setContent(`<!doctype html><style>
    body{margin:0;padding:12px;background:#777;font:14px sans-serif;display:grid;grid-template-columns:repeat(${COLUMNS},1fr);gap:12px}
    figure{margin:0}figcaption{color:#fff;padding:2px 0}div{height:520px;overflow:hidden}img{width:100%;display:block}
  </style>${cards.join('')}`);
  await page.screenshot({ path: join(folder, fileName), fullPage: true });
  await page.close();
}
