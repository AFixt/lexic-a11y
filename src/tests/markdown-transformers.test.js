// Uses the real @lexical/markdown module (no mocks) to validate that the
// curated transformer set only relies on node types the editor registers.
import { CodeNode } from '@lexical/code';
import { $createLinkNode, LinkNode } from '@lexical/link';
import { ListItemNode, ListNode } from '@lexical/list';
import {
  $convertToMarkdownString,
  CHECK_LIST,
  CODE,
  HEADING,
  HIGHLIGHT,
  INLINE_CODE,
  ORDERED_LIST,
  QUOTE,
  UNORDERED_LIST,
} from '@lexical/markdown';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor } from 'lexical';

import { CODE_BLOCK, EDITOR_TRANSFORMERS, SAFE_LINK } from '../utils/markdown-transformers';

// Must mirror editorConfig.nodes in src/components/Editor.js
const REGISTERED_NODES = [HeadingNode, ListNode, ListItemNode, QuoteNode, LinkNode, CodeNode];

describe('EDITOR_TRANSFORMERS', () => {
  it('includes the supported block transformers', () => {
    expect(EDITOR_TRANSFORMERS).toContain(HEADING);
    expect(EDITOR_TRANSFORMERS).toContain(QUOTE);
    expect(EDITOR_TRANSFORMERS).toContain(UNORDERED_LIST);
    expect(EDITOR_TRANSFORMERS).toContain(ORDERED_LIST);
    expect(EDITOR_TRANSFORMERS).toContain(SAFE_LINK);
    // CodeNode is registered in the editor, so the ``` fence and `inline`
    // shortcuts must be wired (issue #81).
    expect(EDITOR_TRANSFORMERS).toContain(CODE_BLOCK);
    expect(EDITOR_TRANSFORMERS).not.toContain(CODE);
    expect(EDITOR_TRANSFORMERS).toContain(INLINE_CODE);
  });

  it('only depends on node types registered in the editor', () => {
    EDITOR_TRANSFORMERS.forEach((transformer) => {
      const dependencies = transformer.dependencies || [];
      dependencies.forEach((dependency) => {
        expect(REGISTERED_NODES).toContain(dependency);
      });
    });
  });

  it('excludes transformers for unsupported features', () => {
    // CHECK_LIST requires check-list support, HIGHLIGHT has no theme styling
    expect(EDITOR_TRANSFORMERS).not.toContain(CHECK_LIST);
    expect(EDITOR_TRANSFORMERS).not.toContain(HIGHLIGHT);
  });

  it('wires real transformers whose triggers fire on the expected markdown', () => {
    // Behavioral check against the actual @lexical/markdown transformer objects:
    // the block triggers must recognize the markdown the user types.
    const heading = EDITOR_TRANSFORMERS.find((t) => t === HEADING);
    const unordered = EDITOR_TRANSFORMERS.find((t) => t === UNORDERED_LIST);
    const ordered = EDITOR_TRANSFORMERS.find((t) => t === ORDERED_LIST);
    const code = EDITOR_TRANSFORMERS.find((t) => t === CODE_BLOCK);

    expect(heading.regExp.test('# ')).toBe(true);
    expect(heading.regExp.test('### ')).toBe(true);
    expect(heading.regExp.test('plain text')).toBe(false);

    expect(unordered.regExp.test('- ')).toBe(true);
    expect(ordered.regExp.test('1. ')).toBe(true);

    expect(code.regExp.test('``` ')).toBe(true);
    expect(code.regExp.test('```js ')).toBe(true);
    expect(code.regExp.test('`` ')).toBe(false);
  });
});

describe('links in the Markdown output', () => {
  function markdownFor(url, attributes, text = 'js') {
    const editor = createEditor({
      nodes: REGISTERED_NODES,
      onError: (e) => {
        throw e;
      },
    });
    let markdown;
    editor.update(
      () => {
        const link = $createLinkNode(url, attributes).append(
          $createTextNode(text).toggleFormat('bold'),
        );
        $getRoot().append($createParagraphNode().append($createTextNode('a '), link));
        markdown = $convertToMarkdownString(EDITOR_TRANSFORMERS);
      },
      { discrete: true },
    );
    return markdown;
  }

  it.each(['javascript:alert(1)', 'JavaScript:alert(1)', ' data:text/html,x', 'vbscript:x'])(
    'leaves out a URL that isSafeUrl refuses: %s',
    (url) => {
      expect(markdownFor(url)).toBe('a **js**');
    },
  );

  it('keeps a safe link', () => {
    expect(markdownFor('https://example.com/')).toBe('a **[js](https://example.com/)**');
  });

  // Neither is seen in the editor, so neither may become a second link or be
  // decoded into a javascript: one by whoever renders the Markdown (#240).
  it.each([
    [
      'https://x.example/)[y](javascript:alert(1)',
      'https://x.example/%29[y]%28javascript:alert%281%29',
    ],
    ['#)[y](javascript:alert(1)', '#%29[y]%28javascript:alert%281%29'],
    ['javascript&colon;alert', 'javascript&amp;colon;alert'],
    ['javascript&#58;alert', 'javascript&amp;#58;alert'],
    ['javascript\\:alert', 'javascript%5C:alert'],
    ['https://example.com/a <b>', 'https://example.com/a%20%3Cb%3E'],
    ['https://example.com/?a=1&b=2', 'https://example.com/?a=1&b=2'],
  ])('escapes the URL %s', (url, written) => {
    expect(markdownFor(url)).toBe(`a **[js](${written})**`);
  });

  it('keeps a title from ending the link', () => {
    const title = 'say "hi")\n\n[y](javascript:alert(1))';

    expect(markdownFor('https://example.com/', { title })).toBe(
      'a **[js](https://example.com/ "say \\"hi\\") \\[y\\](javascript:alert(1))")**',
    );
  });

  // A `]` in the text breaks the link, so the title may not hold one itself.
  it.each([
    ['[y](javascript:alert(1))', '\\[y\\](javascript:alert(1))'],
    ['<javascript:alert(1)>', '\\<javascript:alert(1)>'],
  ])('keeps the title %s from becoming a link', (title, written) => {
    expect(markdownFor('https://example.com/', { title }, 'a]')).toBe(
      `a **[a\\]](https://example.com/ "${written}")**`,
    );
  });
});
