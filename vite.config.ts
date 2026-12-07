import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * `@micropasts/chrono-manifest/dist/chrono-manifest.css` concatenates three
 * separate Tailwind v4 stylesheets (chrono-manifest, linked-art-viewer, and
 * provenance-timeline). Because the 2nd and 3rd `@layer utilities` blocks
 * re-declare unprefixed utilities (`.hidden`, `.block`, `.flex`, `.bg-white`,
 * `.bg-slate-50`, `.text-slate-900`, etc.) *after* chrono-manifest's `lg:*`,
 * `sm:*`, `hover:*`, and `dark:*` rules in the same cascade layer, source
 * order causes those base utilities to override responsive and dark variants.
 *
 * This plugin merges all `@layer utilities` blocks in `chrono-manifest.css`
 * into one properly ordered `@layer utilities` block (base -> state ->
 * responsive -> dark -> dark+state/responsive).
 */
function mergeChronoManifestTailwindUtilities(css: string): string {
  const token = '@layer utilities{';
  const blocks: Array<{ start: number; end: number; body: string }> = [];
  let searchFrom = 0;

  while (true) {
    const start = css.indexOf(token, searchFrom);
    if (start === -1) break;
    const bodyStart = start + token.length;
    let depth = 1;
    let i = bodyStart;
    let inStr: string | null = null;
    for (; i < css.length; i++) {
      const ch = css[i];
      if (inStr) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = ch;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) break;
      }
    }
    blocks.push({ start, end: i + 1, body: css.slice(bodyStart, i) });
    searchFrom = i + 1;
  }

  if (blocks.length <= 1) return css;

  const splitTopLevelRules = (body: string): string[] => {
    const rules: string[] = [];
    let start = 0;
    let depth = 0;
    let inStr: string | null = null;
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (inStr) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = ch;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const rule = body.slice(start, i + 1).trim();
          if (rule) rules.push(rule);
          start = i + 1;
        }
      }
    }
    return rules;
  };

  const tier0Base: string[] = [];
  const tier1State: string[] = [];
  const tier2Responsive: Array<{ bp: number; rule: string }> = [];
  const tier3Dark: string[] = [];
  const tier4DarkVariant: string[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    for (const rule of splitTopLevelRules(block.body)) {
      if (seen.has(rule)) continue;
      seen.add(rule);

      const braceIdx = rule.indexOf('{');
      const prelude = braceIdx === -1 ? rule : rule.slice(0, braceIdx);
      const isDark = rule.includes('dark\\:');

      if (prelude.startsWith('@media')) {
        if (isDark) {
          tier4DarkVariant.push(rule);
        } else {
          const minW = prelude.match(/min-width\s*:\s*([\d.]+)rem/);
          if (minW) {
            tier2Responsive.push({ bp: parseFloat(minW[1]), rule });
          } else {
            tier1State.push(rule);
          }
        }
      } else if (prelude.startsWith('@supports')) {
        const inner = rule.slice(braceIdx + 1);
        const innerPrelude = inner.slice(0, inner.indexOf('{'));
        if (isDark) {
          if (innerPrelude.includes(':hover') || innerPrelude.includes(':focus')) {
            tier4DarkVariant.push(rule);
          } else {
            tier3Dark.push(rule);
          }
        } else if (innerPrelude.includes('\\:') || innerPrelude.includes(':')) {
          tier1State.push(rule);
        } else {
          tier0Base.push(rule);
        }
      } else if (isDark) {
        if (
          prelude.includes(':hover') ||
          prelude.includes(':focus') ||
          prelude.includes(':active') ||
          prelude.includes(':disabled')
        ) {
          tier4DarkVariant.push(rule);
        } else {
          tier3Dark.push(rule);
        }
      } else if (prelude.includes('\\:') || prelude.includes(':')) {
        tier1State.push(rule);
      } else {
        tier0Base.push(rule);
      }
    }
  }

  tier2Responsive.sort((a, b) => a.bp - b.bp);

  const mergedUtilities =
    '@layer utilities{' +
    [
      ...tier0Base,
      ...tier1State,
      ...tier2Responsive.map((entry) => entry.rule),
      ...tier3Dark,
      ...tier4DarkVariant,
    ].join('') +
    '}';

  let result = '';
  let cursor = 0;
  blocks.forEach((block, idx) => {
    result += css.slice(cursor, block.start);
    if (idx === 0) {
      result += mergedUtilities;
    }
    cursor = block.end;
  });
  result += css.slice(cursor);
  return result;
}

function chronoManifestCssFixPlugin(): Plugin {
  return {
    name: 'chrono-manifest-css-layer-fix',
    enforce: 'pre',
    transform(code, id) {
      if (id.includes('@micropasts/chrono-manifest') && id.endsWith('.css')) {
        return {
          code: mergeChronoManifestTailwindUtilities(code),
          map: null,
        };
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [chronoManifestCssFixPlugin(), react()],
  base: './',
  worker: {
    format: 'es',
  },
  resolve: {
    dedupe: ['maplibre-gl'],
  },
});