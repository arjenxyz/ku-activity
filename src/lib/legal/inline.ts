/** Yasal metinlerdeki satır içi biçimi (kalın, kod, [yer tutucu]) düğümlere ayırır. */
export type InlineNode =
  | { k: 'text'; v: string }
  | { k: 'code'; v: string }
  | { k: 'bold'; children: InlineNode[] }
  | { k: 'placeholder'; v: string };

export function parseInline(src: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let buf = '';
  const flush = () => {
    if (buf) nodes.push({ k: 'text', v: buf });
    buf = '';
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i) {
        flush();
        nodes.push({ k: 'code', v: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (src.startsWith('**', i)) {
      const end = src.indexOf('**', i + 2);
      if (end > i) {
        flush();
        nodes.push({ k: 'bold', children: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if (ch === '[') {
      let depth = 0;
      let j = i;
      for (; j < src.length; j += 1) {
        if (src[j] === '[') depth += 1;
        else if (src[j] === ']') {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      if (j < src.length) {
        flush();
        nodes.push({ k: 'placeholder', v: src.slice(i, j + 1) });
        i = j + 1;
        continue;
      }
    }
    buf += ch;
    i += 1;
  }
  flush();
  return nodes;
}

/** Metinde (kod dışında) kaç yer tutucu kaldığını sayar. */
export function countPlaceholders(src: string): number {
  return parseInline(src).reduce((sum, node) => {
    if (node.k === 'placeholder') return sum + 1;
    if (node.k === 'bold') return sum + node.children.filter((c) => c.k === 'placeholder').length;
    return sum;
  }, 0);
}
