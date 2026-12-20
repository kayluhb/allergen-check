/** On-device OCR returns one string per text block, with line breaks where the label wrapped. */
export function ocrBlocksToText(blocks: string[]): string {
  return blocks
    .map((block) => block.split('\n').map((line) => line.trim()).filter(Boolean).join(' '))
    .map((block) => block.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}
