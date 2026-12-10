// INV-441: the ``` Markdown shortcut keeps any language name keepCodeLanguages
// accepts, not only the ones Prism has loaded. Drives the transformer the
// editor actually registers against real Lexical nodes.
import { $isCodeNode, CodeNode } from '@lexical/code';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor } from 'lexical';

import { markdownShortcutTransformers, resolveAllowedFormats } from '../utils/allowed-formats';

const codeTransformer = () =>
  markdownShortcutTransformers(resolveAllowedFormats()).find((t) =>
    t.dependencies?.includes(CodeNode),
  );

// Type `typed` into an empty paragraph and fire the block shortcut, as
// MarkdownShortcutPlugin does; return the language of the resulting block.
function shortcut(typed) {
  const editor = createEditor({
    nodes: [CodeNode],
    onError: (e) => {
      throw e;
    },
  });
  const transformer = codeTransformer();
  let language = 'no block';
  editor.update(
    () => {
      const paragraph = $createParagraphNode();
      const text = $createTextNode(typed);
      paragraph.append(text);
      $getRoot().append(paragraph);
      const match = typed.match(transformer.regExp);
      if (!match) return;
      text.setTextContent(typed.slice(match[0].length));
      transformer.replace(paragraph, [text], match, false);
      const block = $getRoot().getFirstChild();
      language = $isCodeNode(block) ? (block.getLanguage() ?? null) : 'no block';
    },
    { discrete: true },
  );
  return language;
}

describe('the ``` shortcut (INV-441)', () => {
  it.each(['c++', 'c#', 'bash', 'objective-c', 'javascript'])('keeps %s', (language) => {
    expect(shortcut(`\`\`\`${language} `)).toBe(language);
  });

  it('makes a block with no language from a bare fence', () => {
    expect(shortcut('``` ')).toBeNull();
  });

  it('keeps no name that keepCodeLanguages would refuse', () => {
    expect(shortcut('```hasOwnProperty ')).toBeNull();
  });
});
