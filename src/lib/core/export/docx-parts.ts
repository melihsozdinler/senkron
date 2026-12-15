/** The parts of a Word document that are the same for every export. */

/** Page text width in twentieths of a point: A4 with 2.54 cm margins. */
export const TEXT_WIDTH = 9026;
/** How far each level of a list is set in, and how far a quote is. */
export const LIST_STEP = 720;
export const QUOTE_STEP = 480;
export const MARKER_WIDTH = 360;
/** The deepest list level the format has. */
export const MAX_LEVEL = 8;

export const CODE_FONT = 'Courier New';

const HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

export const DOCUMENT_NAMESPACES = [
  W,
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
].join(' ');

export const SECTION =
  '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
  '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>' +
  '</w:sectPr>';

export const xmlFile = (body: string) => HEADER + body;

export const ROOT_RELATIONSHIPS = xmlFile(
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '</Relationships>'
);

export function contentTypes(imageExtensions: readonly string[], comments = false): string {
  const images = imageExtensions
    .map((extension) => {
      const type = extension === 'jpg' ? 'jpeg' : extension;
      return `<Default Extension="${extension}" ContentType="image/${type}"/>`;
    })
    .join('');
  return xmlFile(
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      images +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
      (comments
        ? '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>'
        : '') +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '</Types>'
  );
}

/** `[size in half points, space before, space after]` for headings 1 to 6. */
const HEADINGS = [
  [40, 360, 160],
  [32, 320, 120],
  [28, 280, 100],
  [24, 240, 80],
  [22, 200, 80],
  [22, 200, 80]
];

const headingStyle = ([size, before, after]: number[], index: number) =>
  `<w:style w:type="paragraph" w:styleId="Heading${index + 1}">` +
  `<w:name w:val="heading ${index + 1}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>` +
  `<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${index}"/></w:pPr>` +
  `<w:rPr><w:b/>${index === 5 ? '<w:i/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr>` +
  '</w:style>';

export const STYLES = xmlFile(
  `<w:styles ${W}>` +
    '<w:docDefaults>' +
    '<w:rPrDefault><w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault>' +
    '</w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    HEADINGS.map(headingStyle).join('') +
    '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="BFBFBF"/></w:pBdr></w:pPr>' +
    '<w:rPr><w:color w:val="595959"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F4F4F4"/><w:spacing w:line="240" w:lineRule="auto"/></w:pPr>' +
    `<w:rPr><w:rFonts w:ascii="${CODE_FONT}" w:hAnsi="${CODE_FONT}" w:cs="${CODE_FONT}"/><w:noProof/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>` +
    '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/>' +
    '<w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>' +
    '</w:styles>'
);

/** The ids of the lists every document has; numbered lists get their own after these. */
export const BULLET_LIST = 1;
export const TASK_LIST = 2;
export const FIRST_NUMBERED_LIST = 3;

const BULLETS = ['•', '◦', '▪'];
const NUMBER_FORMATS = ['decimal', 'lowerLetter', 'lowerRoman'];

function levels(format: (level: number) => string, text: (level: number) => string): string {
  let out = '';
  for (let level = 0; level <= MAX_LEVEL; level++) {
    out +=
      `<w:lvl w:ilvl="${level}"><w:start w:val="1"/><w:numFmt w:val="${format(level)}"/>` +
      `<w:lvlText w:val="${text(level)}"/><w:lvlJc w:val="left"/>` +
      `<w:pPr><w:ind w:left="${LIST_STEP * (level + 1)}" w:hanging="${MARKER_WIDTH}"/></w:pPr></w:lvl>`;
  }
  return out;
}

const abstractList = (id: number, body: string) =>
  `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${body}</w:abstractNum>`;

/** A numbered list, which starts counting at `start` on its own `level`. */
export interface NumberedList {
  id: number;
  level: number;
  start: number;
}

export function numbering(numbered: readonly NumberedList[]): string {
  return xmlFile(
    `<w:numbering ${W}>` +
      abstractList(
        0,
        levels(
          () => 'bullet',
          (level) => BULLETS[level % BULLETS.length]
        )
      ) +
      abstractList(
        1,
        levels(
          (level) => NUMBER_FORMATS[level % NUMBER_FORMATS.length],
          (level) => `%${level + 1}.`
        )
      ) +
      // Task items carry their own box, so this list draws no marker.
      abstractList(
        2,
        levels(
          () => 'none',
          () => ''
        )
      ) +
      `<w:num w:numId="${BULLET_LIST}"><w:abstractNumId w:val="0"/></w:num>` +
      `<w:num w:numId="${TASK_LIST}"><w:abstractNumId w:val="2"/></w:num>` +
      numbered
        .map(
          (list) =>
            `<w:num w:numId="${list.id}"><w:abstractNumId w:val="1"/>` +
            `<w:lvlOverride w:ilvl="${list.level}"><w:startOverride w:val="${list.start}"/></w:lvlOverride></w:num>`
        )
        .join('') +
      '</w:numbering>'
  );
}

export function coreProperties(escapedTitle: string): string {
  return xmlFile(
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      `<dc:title>${escapedTitle}</dc:title>` +
      '</cp:coreProperties>'
  );
}
