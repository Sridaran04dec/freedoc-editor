import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, LevelFormat,
  Table, TableRow, TableCell, WidthType, ImageRun, ShadingType,
} from 'docx';

const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED };
const HEADINGS = [null, HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];

function toHex(c) {
  if (!c) return undefined;
  if (c.startsWith('#')) return c.slice(1).padStart(6, '0').toUpperCase();
  const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return undefined;
  return [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function runs(nodes = []) {
  return nodes.flatMap((n) => {
    if (n.type === 'hardBreak') return [new TextRun({ break: 1 })];
    if (n.type !== 'text') return [];
    const o = { text: n.text };
    for (const m of n.marks || []) {
      if (m.type === 'bold') o.bold = true;
      if (m.type === 'italic') o.italics = true;
      if (m.type === 'underline') o.underline = {};
      if (m.type === 'strike') o.strike = true;
      if (m.type === 'code') o.font = 'Courier New';
      if (m.type === 'textStyle') {
        const hex = toHex(m.attrs?.color);
        if (hex) o.color = hex;
        const px = parseFloat(m.attrs?.fontSize);
        if (px) o.size = Math.round(px * 1.5); // px -> half-points
      }
    }
    return [new TextRun(o)];
  });
}

function loadImageSize(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: 400, h: 300 });
    img.src = src;
  });
}

async function imageParagraph(node) {
  const src = node.attrs?.src || '';
  const m = src.match(/^data:image\/(png|jpe?g|gif);base64,(.+)$/i);
  if (!m) return [new Paragraph({ children: [new TextRun({ text: '[image not embedded]', italics: true })] })];
  const type = m[1].toLowerCase().replace('jpeg', 'jpg');
  const bin = atob(m[2]);
  const data = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const { w, h } = await loadImageSize(src);
  const k = Math.min(1, 600 / w);
  return [new Paragraph({ children: [new ImageRun({ type, data, transformation: { width: Math.round(w * k), height: Math.round(h * k) } })] })];
}

let orderedInstance = 0;

async function listBlocks(list, level, ordered, instance) {
  const out = [];
  for (const item of list.content || []) {
    for (const child of item.content || []) {
      if (child.type === 'paragraph') {
        out.push(new Paragraph({
          children: runs(child.content),
          ...(ordered ? { numbering: { reference: 'ordered', level, instance } } : { bullet: { level } }),
        }));
      } else if (child.type === 'bulletList') out.push(...(await listBlocks(child, level + 1, false)));
      else if (child.type === 'orderedList') out.push(...(await listBlocks(child, level + 1, true, ++orderedInstance)));
    }
  }
  return out;
}

async function blocks(node) {
  switch (node.type) {
    case 'paragraph':
      return [new Paragraph({ children: runs(node.content), alignment: ALIGN[node.attrs?.textAlign] })];
    case 'heading':
      return [new Paragraph({ children: runs(node.content), heading: HEADINGS[node.attrs?.level || 1], alignment: ALIGN[node.attrs?.textAlign] })];
    case 'bulletList':
      return listBlocks(node, 0, false);
    case 'orderedList':
      return listBlocks(node, 0, true, ++orderedInstance);
    case 'blockquote': {
      const inner = (await Promise.all((node.content || []).map(blocks))).flat();
      return inner.map((p) => p);
    }
    case 'codeBlock':
      return [new Paragraph({ children: [new TextRun({ text: (node.content || []).map((t) => t.text).join(''), font: 'Courier New' })] })];
    case 'horizontalRule':
      return [new Paragraph({ children: [] })];
    case 'image':
      return imageParagraph(node);
    case 'table': {
      const rows = [];
      for (const r of node.content || []) {
        const cells = [];
        for (const c of r.content || []) {
          const inner = (await Promise.all((c.content || []).map(blocks))).flat();
          cells.push(new TableCell({
            children: inner.length ? inner : [new Paragraph({})],
            shading: c.type === 'tableHeader' ? { type: ShadingType.CLEAR, fill: 'EFF5EF', color: 'auto' } : undefined,
          }));
        }
        rows.push(new TableRow({ children: cells }));
      }
      return [new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }), new Paragraph({})];
    }
    default:
      return [];
  }
}

export async function jsonToDocxBlob(json) {
  orderedInstance = 0;
  const children = (await Promise.all((json.content || []).map(blocks))).flat();
  const levels = Array.from({ length: 9 }, (_, i) => ({
    level: i, format: LevelFormat.DECIMAL, text: `%${i + 1}.`, alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } },
  }));
  const doc = new Document({
    numbering: { config: [{ reference: 'ordered', levels }] },
    styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } },
    sections: [{ children: children.length ? children : [new Paragraph({})] }],
  });
  return Packer.toBlob(doc);
}
